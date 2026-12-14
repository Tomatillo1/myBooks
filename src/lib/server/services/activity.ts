/**
 * Fil d'activité : écrit au moment de l'action (ajout, « En cours », « Lu », avis).
 * L'import Babelio n'écrit rien ici (pas de 400 lignes d'un coup chez les amis).
 * Les ajouts seulement en wishlist n'y apparaissent jamais (surprises cadeaux).
 * Une action annulée (toast « Annuler », livre retiré) efface l'activité récente qui ne vaut plus.
 */
import type { Entry, Status } from '$lib/books';
import { prisma } from '$lib/server/prisma';

type Kind = 'ADDED' | 'STARTED' | 'FINISHED' | 'REVIEWED';
const RECENT_MS = 15 * 60 * 1000;

async function add(userId: string, bookId: string, kind: Kind) {
	// Pas de doublon si on bascule plusieurs fois dans le quart d'heure
	await prisma.activity.deleteMany({
		where: { userId, bookId, kind, createdAt: { gte: new Date(Date.now() - RECENT_MS) } }
	});
	await prisma.activity.create({ data: { userId, bookId, kind } });
}

const kindOf = (s: Status | null): Kind | null =>
	s === 'LU' ? 'FINISHED' : s === 'EN_COURS' ? 'STARTED' : null;

/** Après l'enregistrement de la place d'un livre (feuille d'ajout, scan, saga, ajout manuel). */
export async function onEntrySaved(
	userId: string,
	bookId: string,
	before: { status: Status | null } | null,
	after: Entry | null
) {
	if (after) {
		const k = kindOf(after.status);
		if (!before) {
			if (k) await add(userId, bookId, k);
			else if (after.status) await add(userId, bookId, 'ADDED');
			// Seulement en wishlist : pas dans le fil
			else if (after.owned || after.folders.length) await add(userId, bookId, 'ADDED');
		} else if (before.status !== after.status && k) await add(userId, bookId, k);
	}
	await prune(userId, bookId, after);
}

/** Statut changé ailleurs (« J'ai fini », nouvelle lecture). */
export async function onStatusSet(
	userId: string,
	bookId: string,
	before: Status | null,
	status: Status
) {
	const k = kindOf(status);
	if (k && before !== status) await add(userId, bookId, k);
}

/** Avis écrit (texte « visible par les amis ») ; pas en double avec un « a fini » du jour. */
export async function onReview(
	userId: string,
	bookId: string,
	hadText: boolean,
	text: string | null
) {
	if (!text || hadText) return;
	const finished = await prisma.activity.count({
		where: {
			userId,
			bookId,
			kind: 'FINISHED',
			createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) }
		}
	});
	if (!finished) await add(userId, bookId, 'REVIEWED');
}

/** Efface l'activité récente que l'état actuel contredit (Annuler, retrait, statut changé). */
async function prune(userId: string, bookId: string, now: Entry | null) {
	const stale: Kind[] = !now
		? ['ADDED', 'STARTED', 'FINISHED', 'REVIEWED']
		: [
				...(now.status !== 'LU' ? (['FINISHED'] as Kind[]) : []),
				...(now.status !== 'EN_COURS' && now.status !== 'LU' ? (['STARTED'] as Kind[]) : [])
			];
	if (!stale.length) return;
	await prisma.activity.deleteMany({
		where: {
			userId,
			bookId,
			kind: { in: stale },
			createdAt: { gte: new Date(Date.now() - RECENT_MS) }
		}
	});
}
