/**
 * Corrections de sagas par l'utilisateur : ranger un livre dans une saga (ou aucune), renommer une
 * saga, fixer son nombre de tomes, renuméroter ou retirer des livres, fusionner, revenir à la
 * détection automatique. Tout est enregistré pour moi seul (UserBookSaga, UserSaga) ; seules les
 * sagas que j'ai créées (ownerId) sont modifiées directement.
 */
import { randomBytes } from 'node:crypto';
import { DomainError } from '$lib/server/errors';
import { prisma } from '$lib/server/prisma';
import { maxPositions, myLinks, sagaMeta } from './saga-links';
import { bookSagaInfo } from './sagas';

const createId = () =>
	[...randomBytes(24)].map((b) => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');

async function mustExist(sagaId: string) {
	const s = await prisma.saga.findUnique({
		where: { id: sagaId },
		select: { id: true, name: true, total: true, ownerId: true }
	});
	if (!s) throw new DomainError(404, 'Saga introuvable');
	return s;
}

/** Ma saga pour ce livre : existante, nouvelle (nom), ou aucune. Renvoie le nouveau badge. */
export async function setBookSaga(
	userId: string,
	bookId: string,
	input: {
		sagaId: string | null;
		name: string | null;
		total: number | null;
		position: number | null;
	}
) {
	const [book, entry] = await Promise.all([
		prisma.book.findUnique({
			where: { id: bookId },
			select: { id: true, title: true, authors: true }
		}),
		prisma.userBook.findUnique({
			where: { userId_bookId: { userId, bookId } },
			select: { id: true }
		})
	]);
	if (!book) throw new DomainError(404, 'Livre introuvable');
	if (!entry) throw new DomainError(400, 'Ajoute d’abord ce livre à ta bibliothèque');
	let sagaId = input.sagaId;
	if (sagaId) await mustExist(sagaId);
	else if (input.name) {
		sagaId = `my_${createId()}`;
		await prisma.saga.create({
			data: {
				id: sagaId,
				name: input.name,
				author: book.authors[0] ?? null,
				total: Math.max(input.total ?? 0, input.position ?? 1),
				ownerId: userId
			}
		});
	}
	const position = sagaId ? input.position : null;
	await prisma.userBookSaga.upsert({
		where: { userId_bookId: { userId, bookId } },
		create: { userId, bookId, sagaId, position },
		update: { sagaId, position }
	});
	return bookSagaInfo(userId, book);
}

/** « Modifier la saga » : nom, nombre de tomes, n° de chacun de mes livres (null = retiré). */
export async function editSaga(
	userId: string,
	sagaId: string,
	input: { name: string; total: number; books: { bookId: string; position: number | null }[] }
) {
	const saga = await mustExist(sagaId);
	const links = await myLinks(userId, [sagaId]);
	const wanted = new Map(input.books.map((b) => [b.bookId, b.position]));
	const kept = links.map((l) => (wanted.has(l.bookId) ? wanted.get(l.bookId)! : l.position));
	const max = Math.max(0, ...kept.filter((p): p is number => p != null));
	if (input.total < max)
		throw new DomainError(400, `Tu as le tome ${max} : indique au moins ${max} tomes`);

	for (const l of links) {
		if (!wanted.has(l.bookId)) continue;
		const position = wanted.get(l.bookId)!;
		if (position === l.position) continue;
		await prisma.userBookSaga.upsert({
			where: { userId_bookId: { userId, bookId: l.bookId } },
			create: { userId, bookId: l.bookId, sagaId: position ? sagaId : null, position },
			update: { sagaId: position ? sagaId : null, position }
		});
	}

	if (saga.ownerId === userId) {
		// Saga créée par moi : modifiée directement
		await prisma.saga.update({
			where: { id: sagaId },
			data: { name: input.name, total: input.total }
		});
		await prisma.userSaga.deleteMany({ where: { userId, sagaId } });
		return;
	}
	const name = input.name === saga.name ? null : input.name;
	const total = input.total === saga.total ? null : input.total;
	if (!name && !total) await prisma.userSaga.deleteMany({ where: { userId, sagaId } });
	else
		await prisma.userSaga.upsert({
			where: { userId_sagaId: { userId, sagaId } },
			create: { userId, sagaId, name, total },
			update: { name, total }
		});
}

/** Fusionne une saga dans une autre : mes livres passent dans la seconde (mêmes n° de tome). */
export async function mergeSaga(userId: string, from: string, into: string) {
	if (from === into) throw new DomainError(400, 'Choisis une autre saga');
	const [src] = await Promise.all([mustExist(from), mustExist(into)]);
	const [links, target] = await Promise.all([myLinks(userId, [from]), myLinks(userId, [into])]);
	const meta = (await sagaMeta(userId, [into], maxPositions(target))).get(into)!;
	// N° déjà pris dans la saga de destination : le livre est placé à la suite (modifiable ensuite)
	const taken = new Set(target.map((t) => t.position));
	let next = Math.max(meta.total, ...target.map((t) => t.position)) + 1;
	const moved: { bookId: string; position: number }[] = [];
	for (const l of links) {
		const position = taken.has(l.position) ? next++ : l.position;
		taken.add(position);
		await prisma.userBookSaga.upsert({
			where: { userId_bookId: { userId, bookId: l.bookId } },
			create: { userId, bookId: l.bookId, sagaId: into, position },
			update: { sagaId: into, position }
		});
		if (position !== l.position) moved.push({ bookId: l.bookId, position });
	}
	await prisma.userSaga.deleteMany({ where: { userId, sagaId: from } });
	// Saga que j'avais créée : plus utile
	if (src.ownerId === userId) await prisma.saga.delete({ where: { id: from } }).catch(() => {});
	return { count: links.length, moved: moved.map((m) => m.position) };
}

/** « Ce n'est pas une saga » : retire tous mes livres de cette saga. */
export async function deleteSaga(userId: string, sagaId: string) {
	const saga = await mustExist(sagaId);
	const links = await myLinks(userId, [sagaId]);
	for (const l of links)
		await prisma.userBookSaga.upsert({
			where: { userId_bookId: { userId, bookId: l.bookId } },
			create: { userId, bookId: l.bookId, sagaId: null, position: null },
			update: { sagaId: null, position: null }
		});
	await prisma.userSaga.deleteMany({ where: { userId, sagaId } });
	if (saga.ownerId === userId) await prisma.saga.delete({ where: { id: sagaId } }).catch(() => {});
}

/**
 * Revenir à la détection automatique : mon nom et mon nombre de tomes sont oubliés, mes livres
 * détectés dans cette saga y retrouvent leur place d'origine (retirés ou renumérotés), et ceux que
 * j'y avais ajoutés (ou fusionnés) retournent dans leur saga automatique.
 */
export async function resetSaga(userId: string, sagaId: string) {
	await mustExist(sagaId);
	await prisma.userSaga.deleteMany({ where: { userId, sagaId } });
	await prisma.$executeRaw`
		DELETE FROM "UserBookSaga" o
		WHERE o."userId" = ${userId} AND (o."sagaId" = ${sagaId} OR o."bookId" IN (
			SELECT bs."bookId" FROM "BookSaga" bs WHERE bs."sagaId" = ${sagaId}))`;
}

/** Ai-je corrigé cette saga (nom, nombre de tomes, livres retirés, renumérotés ou ajoutés) ? */
export async function hasCorrections(userId: string, sagaId: string) {
	const [pref, rows] = await Promise.all([
		prisma.userSaga.findUnique({
			where: { userId_sagaId: { userId, sagaId } },
			select: { name: true, total: true }
		}),
		prisma.$queryRaw<{ n: number }[]>`
			SELECT count(*)::int AS n FROM "UserBookSaga" o
			LEFT JOIN "BookSaga" bs ON bs."bookId" = o."bookId"
			WHERE o."userId" = ${userId} AND (o."sagaId" = ${sagaId} OR bs."sagaId" = ${sagaId})`
	]);
	return !!(pref && (pref.name || pref.total)) || rows[0].n > 0;
}
