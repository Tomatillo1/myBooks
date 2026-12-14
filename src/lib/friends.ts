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
