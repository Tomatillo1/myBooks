/**
 * Étape 6b : fil d'activité des amis, recommandations, livres en commun.
 */
import { EMPTY_ENTRY, type BookSummary, type Entry, type Status } from '$lib/books';
import type { CommonBook, FeedItem, Person, RecoItem, RecoTarget } from '$lib/friends';
import { ensureBook } from '$lib/server/books/catalog';
import { DomainError } from '$lib/server/errors';
import { prisma } from '$lib/server/prisma';
import { friendIds } from './friends';
import { entriesFor, entryOf, saveEntry } from './library';

const PERSON = { id: true, username: true, avatarUpdatedAt: true } as const;
const BOOK = {
	id: true,
	title: true,
	authors: true,
	publishedDate: true,
	coverUrl: true,
	isbn13: true
} as const;
type BookRow = {
	id: string;
	title: string;
	authors: string[];
	publishedDate: string | null;
	coverUrl: string | null;
	isbn13: string | null;
};
const toPerson = (u: { username: string; avatarUpdatedAt: Date | null }): Person => ({
	username: u.username,
	avatarVersion: u.avatarUpdatedAt ? u.avatarUpdatedAt.getTime() : null
});
const toSummary = (b: BookRow): BookSummary => ({
	id: b.id,
	title: b.title,
	authors: b.authors,
	year: b.publishedDate?.match(/\d{4}/)?.[0] ?? null,
	coverUrl: b.coverUrl,
	isbn13: b.isbn13
});
const parisDay = (d: Date) => d.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });

// ---------------------------------------------------------------------
// Fil d'activité
// ---------------------------------------------------------------------
const PAGE = 60;

/**
 * Activité récente de mes amis, la plus récente d'abord. Une activité qui ne vaut plus
 * (livre retiré, plus « Lu », avis devenu privé) n'est pas montrée. Les ajouts d'un même ami
 * le même jour sont regroupés (« a ajouté 3 livres »).
 */
export async function feed(me: string, before: Date | null) {
	const ids = await friendIds(me);
	if (!ids.length) return { items: [] as FeedItem[], next: null, entries: {}, hasFriends: false };
	const raw = await prisma.activity.findMany({
		// Seulement « a commencé » et « a fini » (fil plus lisible)
		where: {
			userId: { in: ids },
			kind: { in: ['STARTED', 'FINISHED'] },
			...(before ? { createdAt: { lt: before } } : {})
		},
		orderBy: { createdAt: 'desc' },
		take: PAGE,
		include: { user: { select: PERSON }, book: { select: BOOK } }
	});
	const bookIds = [...new Set(raw.map((a) => a.bookId))];
	const users = [...new Set(raw.map((a) => a.userId))];
	const [ubs, reviews] = await Promise.all([
		prisma.userBook.findMany({
			where: { userId: { in: users }, bookId: { in: bookIds } },
			select: { userId: true, bookId: true, status: true }
		}),
		prisma.review.findMany({
			where: { userId: { in: users }, bookId: { in: bookIds }, visibility: 'FRIENDS' },
			select: { userId: true, bookId: true, rating: true, text: true }
		})
	]);
	const key = (u: string, b: string) => `${u}|${b}`;
	const status = new Map(ubs.map((u) => [key(u.userId, u.bookId), u.status as Status | null]));
	const review = new Map(reviews.map((r) => [key(r.userId, r.bookId), r]));

	const items: FeedItem[] = [];
	for (const a of raw) {
		const k = key(a.userId, a.bookId);
		if (!status.has(k)) continue; // plus dans sa bibliothèque
		if (a.kind === 'FINISHED' && status.get(k) !== 'LU') continue;
		const r = review.get(k);
		if (a.kind === 'REVIEWED' && !r?.text) continue;
		const prev = items.at(-1);
		if (
			a.kind === 'ADDED' &&
			prev?.kind === 'ADDED' &&
			prev.person.username === a.user.username &&
			parisDay(new Date(prev.at)) === parisDay(a.createdAt)
		) {
			if (!prev.books.some((b) => b.id === a.bookId)) prev.books.push(toSummary(a.book));
			continue;
		}
		items.push({
			id: a.id,
			kind: a.kind,
			at: a.createdAt.toISOString(),
			person: toPerson(a.user),
			books: [toSummary(a.book)],
			rating: a.kind === 'ADDED' ? null : (r?.rating ?? null),
			review: a.kind === 'FINISHED' || a.kind === 'REVIEWED' ? (r?.text ?? null) : null
		});
	}
	const entries = await entriesFor(me, [
		...new Set(items.flatMap((i) => i.books.map((b) => b.id)))
	]);
	return {
		items,
		next: raw.length === PAGE ? raw.at(-1)!.createdAt.toISOString() : null,
		entries,
		hasFriends: true
	};
}

// ---------------------------------------------------------------------
// Recommandations
// ---------------------------------------------------------------------

/** Amis à qui je peux recommander ce livre (et ce qu'ils en ont déjà). */
export async function recoTargets(me: string, bookId: string) {
	const ids = await friendIds(me);
	if (!ids.length) return [];
	const [users, sent, has] = await Promise.all([
		prisma.user.findMany({ where: { id: { in: ids } }, select: PERSON }),
		prisma.recommendation.findMany({
			where: { fromId: me, bookId, toId: { in: ids } },
			select: { toId: true }
		}),
		prisma.userBook.findMany({
			where: { bookId, userId: { in: ids } },
			select: { userId: true, status: true, owned: true, wishlist: true }
		})
	]);
	const sentTo = new Set(sent.map((s) => s.toId));
	const hasIt = new Map(has.map((h) => [h.userId, h]));
	return users
		.map((u): RecoTarget => {
			const e = hasIt.get(u.id);
			const sent = sentTo.has(u.id);
			return {
				...toPerson(u),
				status: e?.status ?? null,
				owned: e?.owned ?? false,
				wishlist: e?.wishlist ?? false,
				sent,
				// Déjà lu, en cours ou déjà recommandé par moi : impossible
				available: !sent && e?.status !== 'LU' && e?.status !== 'EN_COURS'
			};
		})
		.sort(
			(a, b) =>
				Number(b.available) - Number(a.available) || a.username.localeCompare(b.username, 'fr')
		);
}

/** Recommander un livre à un ou plusieurs amis (pas à ceux qui l'ont lu / le lisent / l'ont déjà reçu de moi). */
export async function recommend(
	me: string,
	bookId: string,
	usernames: string[],
	message: string | null
) {
	const ok = (await recoTargets(me, bookId)).filter(
		(t) => t.available && usernames.includes(t.username)
	);
	if (!ok.length)
		throw new DomainError(400, 'Déjà lu, en cours de lecture ou déjà recommandé par toi');
	if (!(await ensureBook(bookId))) throw new DomainError(404, 'Livre introuvable');
	const users = await prisma.user.findMany({
		where: { username: { in: ok.map((t) => t.username) } },
		select: { id: true }
	});
	await prisma.recommendation.createMany({
		data: users.map((u) => ({ fromId: me, toId: u.id, bookId, message })),
		skipDuplicates: true
	});
	return users.length;
}

/** Onglet Recommandations : reçues (toutes, même ignorées). */
export async function recos(me: string) {
	const received = await prisma.recommendation.findMany({
		where: { toId: me },
		orderBy: { createdAt: 'desc' },
		take: 200,
		include: { from: { select: PERSON }, book: { select: BOOK } }
	});
	const entries = await entriesFor(me, [...new Set(received.map((r) => r.bookId))]);
	return {
		received: received.map(
			(r): RecoItem => ({
				id: r.id,
				person: toPerson(r.from),
				book: toSummary(r.book),
				message: r.message,
				status: r.status,
				at: r.createdAt.toISOString(),
				seen: !!r.seenAt
			})
		),
		entries
	};
}

/** Pastille : recommandations reçues pas encore vues. */
export function unseenRecos(me: string): Promise<number> {
	return prisma.recommendation.count({ where: { toId: me, seenAt: null, status: 'NEW' } });
}

export async function markRecosSeen(me: string) {
	await prisma.recommendation.updateMany({
		where: { toId: me, seenAt: null },
		data: { seenAt: new Date() }
	});
}

/** « Ajouter à ma wishlist », « Ignorer » (gardée dans l'historique) ou la remettre. */
export async function recoAction(me: string, id: string, action: 'wishlist' | 'hide' | 'restore') {
	const r = await prisma.recommendation.findFirst({ where: { id, toId: me } });
	if (!r) throw new DomainError(404, 'Recommandation introuvable');
	let entry: Entry | null = null;
	if (action === 'wishlist') {
		const cur = await entryOf(me, r.bookId);
		entry = await saveEntry(me, r.bookId, { ...(cur ?? EMPTY_ENTRY), wishlist: true });
	}
	await prisma.recommendation.update({
		where: { id },
		data: {
			status: action === 'wishlist' ? 'ADDED' : action === 'hide' ? 'HIDDEN' : 'NEW',
			seenAt: r.seenAt ?? new Date()
		}
	});
	return { entry };
}

// ---------------------------------------------------------------------
// Livres en commun
// ---------------------------------------------------------------------

export async function commonCount(me: string, friendId: string): Promise<number> {
	const rows = await prisma.$queryRaw<{ n: number }[]>`
		SELECT count(*)::int AS n FROM "UserBook" a
		JOIN "UserBook" b ON b."bookId" = a."bookId" AND b."userId" = ${friendId}
		WHERE a."userId" = ${me}`;
	return rows[0]?.n ?? 0;
}

/** Livres que nous avons tous les deux, avec nos deux notes (la sienne si elle est « Amis »). */
export async function commonBooks(me: string, friendId: string): Promise<CommonBook[]> {
	const friendBooks = await prisma.userBook.findMany({
		where: { userId: friendId },
		select: { bookId: true, status: true }
	});
	const theirs = new Map(friendBooks.map((b) => [b.bookId, b.status]));
	const mine = await prisma.userBook.findMany({
		where: { userId: me, bookId: { in: [...theirs.keys()] } },
		select: { status: true, book: { select: BOOK } }
	});
	const ids = mine.map((m) => m.book.id);
	const [myRev, theirRev] = await Promise.all([
		prisma.review.findMany({
			where: { userId: me, bookId: { in: ids } },
			select: { bookId: true, rating: true }
		}),
		prisma.review.findMany({
			where: { userId: friendId, bookId: { in: ids }, visibility: 'FRIENDS' },
			select: { bookId: true, rating: true }
		})
	]);
	const mr = new Map(myRev.map((r) => [r.bookId, r.rating]));
	const tr = new Map(theirRev.map((r) => [r.bookId, r.rating]));
	return mine
		.map((m) => ({
			book: toSummary(m.book),
			mine: { status: m.status, rating: mr.get(m.book.id) ?? null },
			theirs: { status: theirs.get(m.book.id) ?? null, rating: tr.get(m.book.id) ?? null }
		}))
		.sort((a, b) => a.book.title.localeCompare(b.book.title, 'fr'));
}
