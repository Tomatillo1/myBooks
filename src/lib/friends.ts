/**
 * Amis : types partagés entre le serveur et le navigateur.
 */
import type { BookSummary, Status, Visibility } from '$lib/books';

/** Lien entre moi et un autre compte. */
export type Relation = 'self' | 'friends' | 'sent' | 'received' | 'none';

export type Person = { username: string; avatarVersion: number | null };
export type PersonRow = Person & { relation: Relation };
export type Friend = Person & { since: string | null };

/** Un ami qui a ce livre (section « Chez mes amis » de la fiche). */
export type FriendOfBook = Person & {
	status: Status | null;
	owned: boolean;
	wishlist: boolean;
	/** Note et avis seulement s'ils sont « visibles par les amis » */
	rating: number | null;
	review: string | null;
};

export type FriendReview = {
	book: BookSummary;
	rating: number | null;
	text: string | null;
	visibility: Visibility;
};

/** URL de la photo d'un autre compte (version = date de mise à jour, pour le cache). */
export const avatarUrl = (p: Person) =>
	p.avatarVersion ? `/u/${encodeURIComponent(p.username)}/avatar?v=${p.avatarVersion}` : null;

/** « Amis depuis décembre 2026 » */
export function friendsSince(iso: string | null): string {
	if (!iso) return 'Amis';
	const d = new Date(iso);
	return `Amis depuis ${d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })}`;
}

/** Une ligne du fil d'activité (les ajouts d'un même jour sont regroupés). */
export type FeedItem = {
	id: string;
	kind: 'ADDED' | 'STARTED' | 'FINISHED' | 'REVIEWED';
	at: string;
	person: Person;
	books: BookSummary[];
	/** Note et avis seulement s'ils sont « visibles par les amis » */
	rating: number | null;
	review: string | null;
};

export type RecoItem = {
	id: string;
	/** Qui me l'a recommandé (reçues) ou à qui je l'ai recommandé (envoyées) */
	person: Person;
	book: BookSummary;
	message: string | null;
	status: 'NEW' | 'ADDED' | 'HIDDEN';
	at: string;
	seen: boolean;
};

export type CommonBook = {
	book: BookSummary;
	mine: { status: Status | null; rating: number | null };
	theirs: { status: Status | null; rating: number | null };
};

/** « à l'instant », « il y a 5 min », « il y a 3 h », « hier », « il y a 4 j », « 12 nov. » */
export function timeAgo(iso: string, now = Date.now()): string {
	const d = new Date(iso);
	const s = Math.max(0, (now - d.getTime()) / 1000);
	if (s < 60) return 'à l’instant';
	if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
	const day = (t: number) => new Date(t).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
	if (s < 6 * 3600 || day(now) === day(d.getTime())) return `il y a ${Math.floor(s / 3600)} h`;
	if (day(now - 86400000) === day(d.getTime())) return 'hier';
	if (s < 7 * 86400) return `il y a ${Math.ceil(s / 86400)} j`;
	return d.toLocaleDateString('fr-FR', {
		day: 'numeric',
		month: 'short',
		...(d.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}),
		timeZone: 'Europe/Paris'
	});
}
