import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/**
 * Relais des couvertures d'autres sites (Google Books n'autorise pas la lecture directe par
 * l'appli) : utilisé seulement par le service worker pour la copie hors ligne.
 * Réservé aux utilisateurs connectés, et seulement vers les sites de couvertures.
 */
const HOSTS = /(^|\.)(books\.google\.com|googleusercontent\.com|openlibrary\.org|archive\.org)$/;
const MAX = 3 * 1024 * 1024;

export const GET: RequestHandler = async ({ url, fetch }) => {
	let target: URL;
	try {
		target = new URL(url.searchParams.get('u') ?? '');
	} catch {
		error(400, 'Adresse invalide');
	}
	// Suit les redirections à la main pour vérifier chaque site (Open Library → archive.org)
	for (let hop = 0; hop < 4; hop++) {
		if (target.protocol !== 'https:' && target.protocol !== 'http:') error(400, 'Adresse invalide');
		if (!HOSTS.test(target.hostname)) error(400, 'Site non autorisé');
		const res = await fetch(target, { redirect: 'manual' });
		if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
			target = new URL(res.headers.get('location')!, target);
			continue;
		}
		const type = res.headers.get('content-type') ?? '';
		if (!res.ok || !type.startsWith('image/')) error(502, 'Couverture indisponible');
		const body = new Uint8Array(await res.arrayBuffer());
		if (body.byteLength > MAX) error(502, 'Couverture trop lourde');
		return new Response(body, {
			headers: {
				'Content-Type': type,
				'Cache-Control': 'private, max-age=2592000, immutable',
				'X-Content-Type-Options': 'nosniff'
			}
		});
	}
	error(502, 'Trop de redirections');
};
