/**
 * Amis : recherche de pseudos, demandes, liste d'amis, profil d'un ami, « Chez mes amis ».
 *
 * Confidentialité (validée par Thomas) :
 * - un non-ami ne voit que le pseudo et la photo ;
 * - un ami voit toute la bibliothèque, les dossiers « Amis » (pas les privés), la wishlist,
 *   et les notes / avis « visibles par les amis » ; les citations restent privées.
 * - Refuser une demande ne prévient pas : le demandeur voit toujours « Demande envoyée ».
 */
import type { BookSummary } from '$lib/books';
import type { Friend, FriendOfBook, FriendReview, Person, PersonRow, Relation } from '$lib/friends';
import { prisma } from '$lib/server/prisma';
import { DomainError } from '$lib/server/errors';
import { listFolders } from './folders';
import { challengeOf, readCount } from './reading';

const PERSON = { id: true, username: true, avatarUpdatedAt: true, createdAt: true } as const;
type UserRow = { id: string; username: string; avatarUpdatedAt: Date | null; createdAt: Date };

const toPerson = (u: { username: string; avatarUpdatedAt: Date | null }): Person => ({
	username: u.username,
	avatarVersion: u.avatarUpdatedAt ? u.avatarUpdatedAt.getTime() : null
});

const BOOK = {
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

async function userByName(username: string): Promise<UserRow> {
	const u = await prisma.user.findFirst({
		where: { username: { equals: username, mode: 'insensitive' } },
		select: PERSON
	});
	if (!u) throw new DomainError(404, 'Utilisateur introuvable');
	return u;
}

type Link = {
	requesterId: string;
	addresseeId: string;
	status: 'PENDING' | 'DECLINED' | 'ACCEPTED';
	acceptedAt: Date | null;
};

function links(me: string, others: string[]): Promise<Link[]> {
	return prisma.friendship.findMany({
		where: {
			OR: [
				{ requesterId: me, addresseeId: { in: others } },
				{ addresseeId: me, requesterId: { in: others } }
			]
		},
		select: { requesterId: true, addresseeId: true, status: true, acceptedAt: true }
	});
}

function relationOf(
	me: string,
	other: string,
	rows: Link[]
): { relation: Relation; since: Date | null } {
	if (me === other) return { relation: 'self', since: null };
	const mine = rows.filter(
		(r) =>
			(r.requesterId === me && r.addresseeId === other) ||
			(r.requesterId === other && r.addresseeId === me)
	);
	const acc = mine.find((r) => r.status === 'ACCEPTED');
	if (acc) return { relation: 'friends', since: acc.acceptedAt };
	if (mine.some((r) => r.requesterId === me)) return { relation: 'sent', since: null };
	if (mine.some((r) => r.addresseeId === me && r.status === 'PENDING'))
		return { relation: 'received', since: null };
	return { relation: 'none', since: null };
}

/** Pseudos qui contiennent la recherche (ceux qui commencent par elle d'abord). */
export async function searchPeople(me: string, q: string): Promise<PersonRow[]> {
	const s = q.trim().replace(/^@/, '');
	if (s.length < 2) return [];
	const users = await prisma.user.findMany({
		where: { id: { not: me }, username: { contains: s, mode: 'insensitive' } },
		select: PERSON,
		take: 40
	});
	const low = s.toLowerCase();
	users.sort(
		(a, b) =>
			Number(!a.username.toLowerCase().startsWith(low)) -
				Number(!b.username.toLowerCase().startsWith(low)) ||
			a.username.localeCompare(b.username, 'fr')
	);
	const top = users.slice(0, 20);
	const rows = await links(
		me,
		top.map((u) => u.id)
	);
	return top.map((u) => ({ ...toPerson(u), relation: relationOf(me, u.id, rows).relation }));
}

/** Onglet Amis : demandes reçues, envoyées, et mes amis. */
export async function friendsPage(me: string) {
	const rows = await prisma.friendship.findMany({
		where: { OR: [{ requesterId: me }, { addresseeId: me }] },
		include: { requester: { select: PERSON }, addressee: { select: PERSON } },
		orderBy: { createdAt: 'desc' }
	});
	const received: Person[] = [];
	const sent: Person[] = [];
	const friends: Friend[] = [];
	for (const r of rows) {
		const other = r.requesterId === me ? r.addressee : r.requester;
		if (r.status === 'ACCEPTED')
			friends.push({ ...toPerson(other), since: r.acceptedAt?.toISOString() ?? null });
		else if (r.requesterId === me) sent.push(toPerson(other));
		else if (r.status === 'PENDING') received.push(toPerson(other));
	}
	friends.sort((a, b) => a.username.localeCompare(b.username, 'fr'));
	return { received, sent, friends };
}

/** Pastille de l'onglet Amis : demandes reçues en attente. */
export function pendingCount(me: string): Promise<number> {
	return prisma.friendship.count({ where: { addresseeId: me, status: 'PENDING' } });
}

export async function friendIds(me: string): Promise<string[]> {
	const rows = await prisma.friendship.findMany({
		where: { status: 'ACCEPTED', OR: [{ requesterId: me }, { addresseeId: me }] },
		select: { requesterId: true, addresseeId: true }
	});
	return rows.map((r) => (r.requesterId === me ? r.addresseeId : r.requesterId));
}

export type FriendAction = 'send' | 'accept' | 'decline' | 'cancel' | 'remove';

/** Demander, accepter, refuser, annuler, retirer. Renvoie le nouveau lien. */
export async function friendAction(
	me: string,
	username: string,
	action: FriendAction
): Promise<Relation> {
	const other = await userByName(username);
	if (other.id === me) throw new DomainError(400, 'C’est toi !');
	const pair = { requesterId: me, addresseeId: other.id };
	const reverse = { requesterId: other.id, addresseeId: me };
	const now = new Date();
	if (action === 'send') {
		const rows = await links(me, [other.id]);
		const rel = relationOf(me, other.id, rows).relation;
		if (rel === 'friends' || rel === 'sent') return rel;
		// Il m'avait déjà demandé (même si j'avais refusé) : on devient amis
		const fromThem = rows.find((r) => r.requesterId === other.id);
		if (fromThem) {
			await prisma.friendship.update({
				where: { requesterId_addresseeId: reverse },
				data: { status: 'ACCEPTED', acceptedAt: now }
			});
			return 'friends';
		}
		await prisma.friendship.create({ data: pair });
		return 'sent';
	}
	if (action === 'accept') {
		const r = await prisma.friendship.updateMany({
			where: { ...reverse, status: { in: ['PENDING', 'DECLINED'] } },
			data: { status: 'ACCEPTED', acceptedAt: now }
		});
		if (!r.count) throw new DomainError(404, 'Cette demande n’existe plus');
		// Ma propre demande en double, s'il y en avait une
		await prisma.friendship.deleteMany({ where: pair });
		return 'friends';
	}
	if (action === 'decline') {
		await prisma.friendship.updateMany({
			where: { ...reverse, status: 'PENDING' },
			data: { status: 'DECLINED' }
		});
		return 'none';
	}
	if (action === 'cancel') {
		await prisma.friendship.deleteMany({ where: { ...pair, status: { not: 'ACCEPTED' } } });
		return relationOf(me, other.id, await links(me, [other.id])).relation;
	}
	// remove : sans notification, chacun peut redemander ensuite
	await prisma.friendship.deleteMany({ where: { OR: [pair, reverse] } });
	return 'none';
}

/** En-tête d'un profil (/u/pseudo) et lien avec moi. */
export async function personOf(me: string, username: string) {
	const u = await userByName(username);
	const { relation, since } = relationOf(me, u.id, await links(me, [u.id]));
	return {
		id: u.id,
		person: toPerson(u),
		memberSince: u.createdAt.getFullYear(),
		relation,
		since: since?.toISOString() ?? null
	};
}

/** Id d'un ami (404 si ce n'est pas un ami : on ne montre rien d'autre). */
export async function friendIdOf(me: string, username: string): Promise<string> {
	const p = await personOf(me, username);
	if (p.relation !== 'friends') throw new DomainError(404, 'Profil privé');
	return p.id;
}

/** Profil d'un ami : chiffres, en cours, wishlist, dossiers « Amis », derniers avis visibles. */
export async function friendProfile(friendId: string) {
	const [total, challenge, reading, wishCount, wishlist, folders, reviews, reviewCount] =
		await Promise.all([
			prisma.userBook.count({ where: { userId: friendId } }),
			challengeOf(friendId),
			prisma.userBook.findMany({
				where: { userId: friendId, status: 'EN_COURS' },
				orderBy: { statusChangedAt: 'desc' },
				take: 10,
				select: { book: { select: BOOK } }
			}),
			prisma.userBook.count({ where: { userId: friendId, wishlist: true } }),
			prisma.userBook.findMany({
				where: { userId: friendId, wishlist: true },
				orderBy: { addedAt: 'desc' },
				take: 12,
				select: { book: { select: BOOK } }
			}),
			listFolders(friendId),
			prisma.review.findMany({
				where: {
					userId: friendId,
					visibility: 'FRIENDS',
					OR: [{ rating: { not: null } }, { text: { not: null } }]
				},
				orderBy: { updatedAt: 'desc' },
				take: 60,
				select: { rating: true, text: true, visibility: true, book: { select: BOOK } }
			}),
			prisma.review.count({
				where: {
					userId: friendId,
					visibility: 'FRIENDS',
					OR: [{ rating: { not: null } }, { text: { not: null } }]
				}
			})
		]);
	// Livres lus et défi des 3 dernières années (l'année courante change toute seule au 1er janvier)
	const years = [challenge.year, challenge.year - 1, challenge.year - 2];
	const [counts, goals] = await Promise.all([
		Promise.all(years.map((y) => readCount(friendId, y))),
		prisma.challenge.findMany({ where: { userId: friendId, year: { in: years } } })
	]);
	const byYear = years.map((year, i) => ({
		year,
		read: counts[i],
		goal: goals.find((g) => g.year === year)?.goal ?? null
	}));
	return {
		total,
		challenge,
		byYear,
		reviewCount,
		reading: reading.map((r) => toSummary(r.book)),
		wishCount,
		wishlist: wishlist.map((r) => toSummary(r.book)),
		folders: folders.filter((f) => f.visibility === 'FRIENDS'),
		reviews: reviews.map(
			(r): FriendReview => ({
				book: toSummary(r.book),
				rating: r.rating,
				text: r.text,
				visibility: r.visibility
			})
		)
	};
}

/** Dossiers d'un ami que je peux voir. */
export async function visibleFolderIds(friendId: string): Promise<string[]> {
	const rows = await prisma.folder.findMany({
		where: { userId: friendId, visibility: 'FRIENDS' },
		select: { id: true }
	});
	return rows.map((r) => r.id);
}

/** « Chez mes amis » : mes amis qui ont ce livre, avec leur note / avis s'ils sont visibles. */
export async function friendsWithBook(me: string, bookId: string): Promise<FriendOfBook[]> {
	const ids = await friendIds(me);
	if (!ids.length) return [];
	const [entries, reviews] = await Promise.all([
		prisma.userBook.findMany({
			where: { bookId, userId: { in: ids } },
			select: {
				status: true,
				owned: true,
				wishlist: true,
				user: { select: { id: true, username: true, avatarUpdatedAt: true } }
			}
		}),
		prisma.review.findMany({
			where: { bookId, userId: { in: ids }, visibility: 'FRIENDS' },
			select: { userId: true, rating: true, text: true }
		})
	]);
	const rev = new Map(reviews.map((r) => [r.userId, r]));
	const rank = (f: FriendOfBook) =>
		(f.review ? 0 : 4) + (f.rating ? 0 : 2) + (f.status === 'LU' ? 0 : 1);
	return entries
		.map((e) => ({
			...toPerson(e.user),
			status: e.status,
			owned: e.owned,
			wishlist: e.wishlist,
			rating: rev.get(e.user.id)?.rating ?? null,
			review: rev.get(e.user.id)?.text ?? null
		}))
		.sort((a, b) => rank(a) - rank(b) || a.username.localeCompare(b.username, 'fr'));
}
