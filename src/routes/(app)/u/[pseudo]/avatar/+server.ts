import { error } from '@sveltejs/kit';
import { prisma } from '$lib/server/prisma';
import { USERNAME_RE } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Photo d'un compte : visible par tout utilisateur connecté (comme le pseudo, cf. profils privés). */
export const GET: RequestHandler = async ({ params }) => {
	if (!USERNAME_RE.test(params.pseudo)) error(404, 'Introuvable');
	const u = await prisma.user.findFirst({
		where: { username: { equals: params.pseudo, mode: 'insensitive' } },
		select: { avatar: true, avatarMime: true }
	});
	if (!u?.avatar || !u.avatarMime) error(404, 'Pas d’avatar');
	return new Response(u.avatar, {
		headers: {
			'Content-Type': u.avatarMime,
			'Cache-Control': 'private, max-age=31536000, immutable', // l'URL change avec ?v=
			'Content-Security-Policy': "default-src 'none'",
			'X-Content-Type-Options': 'nosniff'
		}
	});
};
