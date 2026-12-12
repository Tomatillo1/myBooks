import { error, json } from '@sveltejs/kit';
import { prisma } from '$lib/server/prisma';
import { preferencesSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Réglages de l'appli (interrupteurs), enregistrés sur le compte. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const parsed = preferencesSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) error(400, 'Requête invalide');
	await prisma.user.update({ where: { id: locals.user!.id }, data: parsed.data });
	return json({ ok: true });
};
