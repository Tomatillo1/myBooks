/**
 * Livres ajoutés à la main (absents des catalogues) : création, modification, saga choisie.
 * Identifiant « m_<cuid> » ; seul leur auteur peut les modifier.
 */
import { randomBytes } from 'node:crypto';
import type { Entry } from '$lib/books';
import { DomainError } from '$lib/server/errors';
import { dropImage, imageUrl, ownImage } from '$lib/server/images';
import { prisma } from '$lib/server/prisma';
import { refreshSagaTotal } from './sagas';
import { myOverride, mySagaChoices } from './saga-links';
import type { ManualBookInput } from '$lib/server/validation';
import { saveEntry } from './library';

/** Identifiant aléatoire en minuscules et chiffres (24 caractères, comme les cuid de Prisma). */
const createId = () =>
	[...randomBytes(24)].map((b) => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');

/** Données du formulaire « Modifier » (null si le livre n'est pas un ajout manuel de cet utilisateur). */
export async function manualBookForEdit(userId: string, id: string) {
	const b = await prisma.book.findFirst({ where: { id, createdById: userId } });
	if (!b) return null;
	// Saga effective : ma correction (fiche du livre) si elle existe, sinon celle du formulaire
	const o = await myOverride(userId, id);
	const bs = o
		? {
				position: o.position,
				saga: o.sagaId
					? await prisma.saga.findUnique({
							where: { id: o.sagaId },
							select: { id: true, name: true }
						})
					: null
			}
		: await prisma.bookSaga.findUnique({
				where: { bookId: id },
				include: { saga: { select: { id: true, name: true } } }
			});
	return {
		id: b.id,
		title: b.title,
		subtitle: b.subtitle,
		authors: b.authors,
		isbn: b.isbn13,
		publisher: b.publisher,
		year: b.publishedDate ? Number(b.publishedDate.slice(0, 4)) : null,
		pageCount: b.pageCount,
		genre: b.categories[0] ?? null,
		description: b.description,
		language: (b.language ?? 'fr') as ManualBookInput['language'],
		coverImageId: b.coverImageId,
		coverUrl: b.coverUrl,
		saga:
			bs?.saga && bs.position ? { id: bs.saga.id, name: bs.saga.name, position: bs.position } : null
	};
}

/** Sagas proposées dans le formulaire : celles de ma bibliothèque et celles que j'ai créées. */
export const sagaChoices = mySagaChoices;

function fields(input: ManualBookInput, coverImageId: string | null) {
	return {
		title: input.title,
		subtitle: input.subtitle,
		authors: input.authors,
		isbn13: input.isbn,
		isbn10: null,
		publisher: input.publisher,
		publishedDate: input.year ? String(input.year) : null,
		pageCount: input.pageCount,
		description: input.description,
		categories: input.genre ? [input.genre] : [],
		language: input.language === 'other' ? null : input.language,
		coverImageId,
		coverUrl: coverImageId ? imageUrl(coverImageId) : null
	};
}

/** Saga choisie : existante, ou nouvelle (créée pour l'occasion, id « my_… »). */
async function linkSaga(userId: string, bookId: string, saga: ManualBookInput['saga']) {
	// Le choix du formulaire remplace une correction faite depuis la fiche
	await prisma.userBookSaga.deleteMany({ where: { userId, bookId } });
	if (!saga) {
		const old = await prisma.bookSaga.findUnique({ where: { bookId }, select: { sagaId: true } });
		// « Pas de saga » : on le note pour ne pas aller la chercher sur Wikidata
		await prisma.bookSaga.upsert({
			where: { bookId },
			create: { bookId, sagaId: null, position: null },
			update: { sagaId: null, position: null, checkedAt: new Date() }
		});
		await refreshSagaTotal(old?.sagaId);
		return;
	}
	let sagaId = saga.id;
	if (sagaId && !(await prisma.saga.findUnique({ where: { id: sagaId }, select: { id: true } })))
		throw new DomainError(400, 'Saga introuvable');
	if (!sagaId) {
		const book = await prisma.book.findUnique({ where: { id: bookId }, select: { authors: true } });
		sagaId = `my_${createId()}`;
		await prisma.saga.create({
			data: {
				id: sagaId,
				name: saga.name!,
				author: book?.authors[0] ?? null,
				total: saga.position,
				ownerId: userId
			}
		});
	}
	const before = await prisma.bookSaga.findUnique({ where: { bookId }, select: { sagaId: true } });
	await prisma.bookSaga.upsert({
		where: { bookId },
		create: { bookId, sagaId, position: saga.position },
		update: { sagaId, position: saga.position, checkedAt: new Date() }
	});
	// Tome au-delà du nombre connu (ex. tome 4 absent de Wikidata) : la saga s'agrandit ;
	// l'ancienne saga (livre déplacé ou renuméroté) reprend sa vraie taille
	await prisma.saga.updateMany({
		where: { id: sagaId, total: { lt: saga.position } },
		data: { total: saga.position }
	});
	if (before?.sagaId && before.sagaId !== sagaId) await refreshSagaTotal(before.sagaId);
	else await refreshSagaTotal(sagaId);
}

export async function createManualBook(userId: string, input: ManualBookInput, entry: Entry) {
	const cover = await ownImage(userId, input.coverImageId, 'COVER');
	const id = `m_${createId()}`;
	await prisma.book.create({ data: { id, createdById: userId, ...fields(input, cover) } });
	await linkSaga(userId, id, input.saga);
	const e = await saveEntry(userId, id, entry);
	return { id, entry: e };
}

export async function updateManualBook(userId: string, id: string, input: ManualBookInput) {
	const before = await prisma.book.findFirst({
		where: { id, createdById: userId },
		select: { coverImageId: true }
	});
	if (!before) throw new DomainError(403, 'Seul l’auteur de cette fiche peut la modifier');
	const cover =
		input.coverImageId === before.coverImageId
			? before.coverImageId
			: await ownImage(userId, input.coverImageId, 'COVER');
	await prisma.book.update({ where: { id }, data: fields(input, cover) });
	await linkSaga(userId, id, input.saga);
	if (before.coverImageId !== cover) await dropImage(userId, before.coverImageId);
	return { id };
}

/** Fiche ajoutée à la main par cet utilisateur (bouton « Modifier la fiche ») ? */
export async function isMyManualBook(userId: string, id: string) {
	if (!id.startsWith('m_')) return false;
	return !!(await prisma.book.findFirst({
		where: { id, createdById: userId },
		select: { id: true }
	}));
}
