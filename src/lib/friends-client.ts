/**
 * Côté navigateur : actions sur un ami (demande, acceptation…).
 */
import type { Relation } from '$lib/friends';

export type FriendAction = 'send' | 'accept' | 'decline' | 'cancel' | 'remove';

export async function friendDo(username: string, action: FriendAction): Promise<Relation> {
	const r = await fetch('/amis/action', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ username, action })
	});
	const d = await r.json().catch(() => null);
	if (!r.ok) throw new Error(d?.message ?? 'Erreur, réessaie');
	return d.relation as Relation;
}

/** Lien d'invitation : mon profil (après connexion ou inscription, on y arrive). */
export async function shareInvite(username: string): Promise<'shared' | 'copied' | 'none'> {
	const url = `${location.origin}/u/${encodeURIComponent(username)}`;
	const text = 'Rejoins-moi sur myBooks pour voir nos bibliothèques :';
	if (navigator.share) {
		try {
			await navigator.share({ title: 'myBooks', text, url });
			return 'shared';
		} catch {
			return 'none'; // partage annulé
		}
	}
	await navigator.clipboard?.writeText(`${text} ${url}`);
	return 'copied';
}
