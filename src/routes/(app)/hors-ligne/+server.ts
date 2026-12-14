import { json } from '@sveltejs/kit';
import { VIEWS } from '$lib/books';
import { prisma } from '$lib/server/prisma';
import { listFolders } from '$lib/server/services/folders';
import { todayParis } from '$lib/reading';
import type { RequestHandler } from './$types';

/**
 * Ce que le service worker garde pour le hors ligne : pages de ma bibliothèque, fiches de mes
 * livres et leurs couvertures. Rien d'Explorer ni des amis (ils ont besoin d'internet).
 */
export const GET: RequestHandler = async ({ locals }) => {
	const userId = locals.user!.id;
	const [folders, books] = await Promise.all([
		listFolders(userId),
		prisma.userBook.findMany({
			where: { userId },
			orderBy: { addedAt: 'desc' },
			select: { book: { select: { id: true, coverUrl: true } } }
		})
	]);
	const year = Number(todayParis().slice(0, 4));
	const pages = [
		'/',
		...VIEWS.map((v) => `/?vue=${v.slug}`),
		'/dossiers',
		...folders.map((f) => `/dossiers/${f.id}`),
		'/sagas',
		'/profil',
		'/profil/stats',
		`/profil/stats?annee=${year - 1}`,
		`/profil/stats?annee=${year - 2}`,
		'/profil/stats?annee=tout',
		'/profil/citations'
	];
	const covers = [
		...new Set([
			...books.map((b) => b.book.coverUrl).filter((c): c is string => !!c),
			...folders.map((f) => f.imageUrl).filter((c): c is string => !!c)
		])
	];
	return json({ pages, fiches: books.map((b) => `/livres/${b.book.id}`), covers });
};
