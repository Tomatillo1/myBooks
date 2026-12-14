/**
 * Ma lecture : lectures (dates, relectures), note et avis, citations, défi annuel, statistiques.
 * Toujours limité à l'utilisateur connecté. Ces données sont rattachées au livre (pas à la
 * bibliothèque) : retirer un livre les garde, elles reviennent si on le rajoute.
 */
import { onReview, onStatusSet } from './activity';
import type { BookSummary, Status, Visibility } from '$lib/books';
import { ensureBook } from '$lib/server/books/catalog';
import { DomainError, notFound } from '$lib/server/errors';
import { dropImage, imageUrl, ownImage } from '$lib/server/images';
import { prisma } from '$lib/server/prisma';
import {
	challengePace,
	computeStats,
	todayParis,
	type BookReading,
	type Day,
	type FinishedRow,
	type QuoteItem
} from '$lib/reading';

/** Date Postgres (DATE, minuit UTC) ↔ « AAAA-MM-JJ » */
const toDay = (d: Date | null): Day | null => (d ? d.toISOString().slice(0, 10) : null);
const fromDay = (d: Day | null): Date | null => (d ? new Date(`${d}T00:00:00Z`) : null);

/** Fenêtre pendant laquelle un changement de statut est considéré comme annulé (toast « Annuler »). */
const UNDO_MS = 10 * 60 * 1000;
const MAX_QUOTES = 500;

async function mustHaveBook(bookId: string) {
	if (!(await ensureBook(bookId))) throw notFound('Livre introuvable dans le catalogue');
}

// ---------------------------------------------------------------------
// Fiche livre
// ---------------------------------------------------------------------
export async function bookReading(userId: string, bookId: string): Promise<BookReading> {
	const [readings, review, quotes] = await Promise.all([
		prisma.reading.findMany({
			where: { userId, bookId },
			orderBy: [{ finishedAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }]
		}),
		prisma.review.findUnique({ where: { userId_bookId: { userId, bookId } } }),
		prisma.quote.findMany({
			where: { userId, bookId },
			orderBy: [{ page: 'asc' }, { createdAt: 'asc' }]
		})
	]);
	return {
		readings: readings.map((r) => ({
			id: r.id,
			startedAt: toDay(r.startedAt),
			finishedAt: toDay(r.finishedAt)
		})),
		review: review
			? {
					rating: review.rating,
					text: review.text,
					visibility: review.visibility,
					updatedAt: review.updatedAt.toISOString()
				}
			: null,
		quotes: quotes.map(toQuote)
	};
}

const toQuote = (q: {
	id: string;
	text: string;
	page: number | null;
	imageId: string | null;
	createdAt: Date;
}): QuoteItem => ({
	id: q.id,
	text: q.text,
	page: q.page,
	imageId: q.imageId,
	imageUrl: q.imageId ? imageUrl(q.imageId) : null,
	createdAt: q.createdAt.toISOString()
});

// ---------------------------------------------------------------------
// Lectures créées automatiquement par les changements de statut
// ---------------------------------------------------------------------
/**
 * Tient les lectures à jour quand le statut d'un livre change :
 * - « En cours » ouvre une lecture (début = aujourd'hui) s'il n'y en a pas d'ouverte ;
 * - « Lu » ferme la lecture ouverte (fin = aujourd'hui) ou en crée une ;
 * - un retour en arrière dans les 10 minutes (bouton « Annuler ») défait ce qui vient d'être fait.
 */
export async function syncReadings(
	userId: string,
	bookId: string,
	from: Status | null,
	to: Status | null
): Promise<void> {
	if (from === to) return;
	const recent = new Date(Date.now() - UNDO_MS);
	const today = fromDay(todayParis());

	if (from === 'LU') {
		const last = await prisma.reading.findFirst({
			where: { userId, bookId, finishedAt: { not: null }, updatedAt: { gt: recent } },
			orderBy: { updatedAt: 'desc' }
		});
		if (last) {
			if (last.startedAt)
				await prisma.reading.update({ where: { id: last.id }, data: { finishedAt: null } });
			else await prisma.reading.delete({ where: { id: last.id } });
		}
	}
	if (from === 'EN_COURS' && to !== 'LU') {
		await prisma.reading.deleteMany({
			where: { userId, bookId, finishedAt: null, createdAt: { gt: recent } }
		});
	}
	if (to === 'EN_COURS') {
		const open = await prisma.reading.findFirst({ where: { userId, bookId, finishedAt: null } });
		if (!open) await prisma.reading.create({ data: { userId, bookId, startedAt: today } });
	}
	if (to === 'LU') {
		const open = await prisma.reading.findFirst({
			where: { userId, bookId, finishedAt: null },
			orderBy: { createdAt: 'desc' }
		});
		// Relecture commencée il y a quelques minutes puis annulée : on la supprime
		const undoReread =
			open &&
			from === 'EN_COURS' &&
			open.createdAt > recent &&
			(await prisma.reading.count({ where: { userId, bookId, finishedAt: { not: null } } })) > 0;
		if (open && undoReread) await prisma.reading.delete({ where: { id: open.id } });
		else if (open)
			await prisma.reading.update({ where: { id: open.id }, data: { finishedAt: today } });
		else await prisma.reading.create({ data: { userId, bookId, finishedAt: today } });
	}
}

/** Met le statut d'un livre (et l'ajoute à la bibliothèque si besoin), sans toucher aux lectures. */
async function setStatus(userId: string, bookId: string, status: Status) {
	const cur = await prisma.userBook.findUnique({
		where: { userId_bookId: { userId, bookId } },
		select: { status: true }
	});
	if (cur?.status === status) return;
	await prisma.userBook.upsert({
		where: { userId_bookId: { userId, bookId } },
		create: { userId, bookId, status, statusChangedAt: new Date() },
		update: { status, statusChangedAt: new Date() }
	});
	await onStatusSet(userId, bookId, cur?.status ?? null, status);
}

// ---------------------------------------------------------------------
// Lectures saisies à la main (« + Nouvelle lecture », modifier, supprimer)
// ---------------------------------------------------------------------
type ReadingInput = { startedAt: Day | null; finishedAt: Day | null };

/**
 * Nouvelle lecture. Sans date de fin, le livre repasse « En cours ».
 * Avec une date de fin, il passe « Lu » s'il n'avait pas de statut ou était « À lire ».
 */
export async function addReading(userId: string, bookId: string, r: ReadingInput) {
	await mustHaveBook(bookId);
	if (!r.finishedAt) {
		const open = await prisma.reading.findFirst({ where: { userId, bookId, finishedAt: null } });
		if (open) throw new DomainError(409, 'Une lecture est déjà en cours pour ce livre');
	}
	await prisma.reading.create({
		data: { userId, bookId, startedAt: fromDay(r.startedAt), finishedAt: fromDay(r.finishedAt) }
	});
	if (!r.finishedAt) await setStatus(userId, bookId, 'EN_COURS');
	else {
		const cur = await prisma.userBook.findUnique({
			where: { userId_bookId: { userId, bookId } },
			select: { status: true }
		});
		if (!cur?.status || cur.status === 'A_LIRE') await setStatus(userId, bookId, 'LU');
	}
}

export async function updateReading(userId: string, id: string, r: ReadingInput) {
	const res = await prisma.reading.updateMany({
		where: { id, userId },
		data: { startedAt: fromDay(r.startedAt), finishedAt: fromDay(r.finishedAt) }
	});
	if (!res.count) throw notFound('Lecture introuvable');
}

export async function deleteReading(userId: string, id: string) {
	const res = await prisma.reading.deleteMany({ where: { id, userId } });
	if (!res.count) throw notFound('Lecture introuvable');
}

// ---------------------------------------------------------------------
// Note et avis
// ---------------------------------------------------------------------
type ReviewInput = { rating: number | null; text: string | null; visibility: Visibility };

/** Enregistre ma note / mon avis ; ni note ni texte = avis supprimé. */
export async function saveReview(userId: string, bookId: string, r: ReviewInput) {
	if (!r.rating && !r.text) {
		await prisma.review.deleteMany({ where: { userId, bookId } });
		return;
	}
	await mustHaveBook(bookId);
	const prev = await prisma.review.findUnique({
		where: { userId_bookId: { userId, bookId } },
		select: { text: true }
	});
	await prisma.review.upsert({
		where: { userId_bookId: { userId, bookId } },
		create: { userId, bookId, ...r },
		update: r
	});
	await onReview(userId, bookId, !!prev?.text, r.text);
}

/**
 * Feuille « J'ai fini » : corrige la date de fin de la dernière lecture terminée
 * (créée au passage en « Lu »), puis enregistre la note et l'avis.
 */
export async function finishBook(
	userId: string,
	bookId: string,
	input: ReviewInput & { finishedAt: Day | null }
) {
	await mustHaveBook(bookId);
	const last = await prisma.reading.findFirst({
		where: { userId, bookId, finishedAt: { not: null } },
		orderBy: [{ finishedAt: 'desc' }, { updatedAt: 'desc' }]
	});
	const finishedAt = fromDay(input.finishedAt);
	if (!finishedAt) {
		// « Je ne sais plus » : la lecture datée d'aujourd'hui, créée à l'instant par le passage
		// en « Lu », est retirée ; le livre reste « Lu », sans date, et ne compte pas dans le défi
		if (last && last.updatedAt > new Date(Date.now() - UNDO_MS))
			await prisma.reading.delete({ where: { id: last.id } });
	} else if (last) {
		// Le début ne peut pas être après la fin
		const startedAt = last.startedAt && last.startedAt > finishedAt ? finishedAt : last.startedAt;
		await prisma.reading.update({ where: { id: last.id }, data: { finishedAt, startedAt } });
	} else await prisma.reading.create({ data: { userId, bookId, finishedAt } });
	await setStatus(userId, bookId, 'LU');
	// Relecture : la feuille ne connaît pas l'avis existant, on ne remplace que ce qui est saisi
	const prev = await prisma.review.findUnique({ where: { userId_bookId: { userId, bookId } } });
	await saveReview(userId, bookId, {
		rating: input.rating ?? prev?.rating ?? null,
		text: input.text ?? prev?.text ?? null,
		visibility: input.text ? input.visibility : (prev?.visibility ?? input.visibility)
	});
}

// ---------------------------------------------------------------------
// Citations
// ---------------------------------------------------------------------
type QuoteInput = { text: string; page: number | null; imageId: string | null };

export async function addQuote(userId: string, bookId: string, q: QuoteInput) {
	await mustHaveBook(bookId);
	if ((await prisma.quote.count({ where: { userId, bookId } })) >= MAX_QUOTES)
		throw new DomainError(409, `${MAX_QUOTES} citations maximum par livre`);
	const imageId = await ownImage(userId, q.imageId, 'QUOTE');
	return toQuote(await prisma.quote.create({ data: { userId, bookId, ...q, imageId } }));
}

export async function updateQuote(userId: string, id: string, q: QuoteInput) {
	const before = await prisma.quote.findFirst({ where: { id, userId }, select: { imageId: true } });
	if (!before) throw notFound('Citation introuvable');
	const imageId =
		q.imageId === before.imageId ? before.imageId : await ownImage(userId, q.imageId, 'QUOTE');
	await prisma.quote.update({ where: { id }, data: { ...q, imageId } });
	if (before.imageId !== imageId) await dropImage(userId, before.imageId);
}

export async function deleteQuote(userId: string, id: string) {
	const before = await prisma.quote.findFirst({ where: { id, userId }, select: { imageId: true } });
	if (!before) throw notFound('Citation introuvable');
	await prisma.quote.delete({ where: { id } });
	await dropImage(userId, before.imageId);
}

export type QuoteWithBook = QuoteItem & { book: BookSummary };

/** Toutes mes citations (plus récentes d'abord). */
export async function myQuotes(userId: string, take = 1000): Promise<QuoteWithBook[]> {
	const rows = await prisma.quote.findMany({
		where: { userId },
		orderBy: { createdAt: 'desc' },
		take,
		include: { book: { select: BOOK_SELECT } }
	});
	return rows.map((q) => ({ ...toQuote(q), book: toSummary(q.book) }));
}

const BOOK_SELECT = {
	id: true,
	title: true,
	authors: true,
	publishedDate: true,
	coverUrl: true,
	isbn13: true
} as const;

function toSummary(b: {
	id: string;
	title: string;
	authors: string[];
	publishedDate: string | null;
	coverUrl: string | null;
	isbn13: string | null;
}): BookSummary {
	return {
		id: b.id,
		title: b.title,
		authors: b.authors,
		year: b.publishedDate?.match(/\d{4}/)?.[0] ?? null,
		coverUrl: b.coverUrl,
		isbn13: b.isbn13
	};
}

// ---------------------------------------------------------------------
// Défi, statistiques, profil
// ---------------------------------------------------------------------
export async function setChallenge(userId: string, year: number, goal: number | null) {
	if (goal === null) await prisma.challenge.deleteMany({ where: { userId, year } });
	else
		await prisma.challenge.upsert({
			where: { userId_year: { userId, year } },
			create: { userId, year, goal },
			update: { goal }
		});
}

/** Livres finis dans l'année (relectures comprises). */
export async function readCount(userId: string, year: number) {
	return prisma.reading.count({
		where: {
			userId,
			finishedAt: { gte: fromDay(`${year}-01-01`)!, lte: fromDay(`${year}-12-31`)! }
		}
	});
}

export type ChallengeInfo = {
	year: number;
	goal: number | null;
	read: number;
	diff: number;
	done: boolean;
};

export async function challengeOf(userId: string): Promise<ChallengeInfo> {
	const today = todayParis();
	const year = Number(today.slice(0, 4));
	const [c, read] = await Promise.all([
		prisma.challenge.findUnique({ where: { userId_year: { userId, year } } }),
		readCount(userId, year)
	]);
	const pace = c ? challengePace(read, c.goal, today) : { diff: 0, done: false };
	return { year, goal: c?.goal ?? null, read, diff: pace.diff, done: pace.done };
}

async function finishedRows(userId: string): Promise<FinishedRow[]> {
	const [readings, reviews] = await Promise.all([
		prisma.reading.findMany({
			where: { userId, finishedAt: { not: null } },
			orderBy: { finishedAt: 'asc' },
			include: { book: { select: { ...BOOK_SELECT, pageCount: true, categories: true } } }
		}),
		prisma.review.findMany({
			where: { userId, rating: { not: null } },
			select: { bookId: true, rating: true }
		})
	]);
	const rating = new Map(reviews.map((r) => [r.bookId, r.rating]));
	return readings.map((r) => ({
		book: { ...toSummary(r.book), pageCount: r.book.pageCount, categories: r.book.categories },
		startedAt: toDay(r.startedAt),
		finishedAt: toDay(r.finishedAt)!,
		rating: rating.get(r.bookId) ?? null
	}));
}

export async function stats(userId: string, year: number | null) {
	return computeStats(await finishedRows(userId), year);
}

/** Profil : défi, 3 chiffres de l'année, dernière citation. */
export async function profileSummary(userId: string) {
	const [challenge, rows, last, quoteCount] = await Promise.all([
		challengeOf(userId),
		finishedRows(userId),
		myQuotes(userId, 1),
		prisma.quote.count({ where: { userId } })
	]);
	const s = computeStats(rows, challenge.year);
	return {
		challenge,
		year: { count: s.count, pages: s.pages, avgRating: s.avgRating },
		lastQuote: last[0] ?? null,
		quoteCount
	};
}

/** Ma note et la date de ma dernière lecture finie, pour une liste de livres. */
export async function readingExtras(userId: string, bookIds: string[], onlyShared = false) {
	if (!bookIds.length) return new Map<string, { rating: number | null; finishedAt: Day | null }>();
	const [reviews, readings] = await Promise.all([
		prisma.review.findMany({
			// Vue par un ami : seulement les notes « visibles par les amis »
			where: { userId, bookId: { in: bookIds }, ...(onlyShared ? { visibility: 'FRIENDS' } : {}) },
			select: { bookId: true, rating: true }
		}),
		prisma.reading.groupBy({
			by: ['bookId'],
			where: { userId, bookId: { in: bookIds }, finishedAt: { not: null } },
			_max: { finishedAt: true }
		})
	]);
	const out = new Map<string, { rating: number | null; finishedAt: Day | null }>();
	for (const id of bookIds) out.set(id, { rating: null, finishedAt: null });
	for (const r of reviews) out.get(r.bookId)!.rating = r.rating;
	for (const r of readings) out.get(r.bookId)!.finishedAt = toDay(r._max.finishedAt);
	return out;
}
