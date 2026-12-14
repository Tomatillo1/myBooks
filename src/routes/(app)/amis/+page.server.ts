import { friendsPage } from '$lib/server/services/friends';
import type { PageServerLoad } from './$types';

/** Onglet Amis : demandes reçues / envoyées et liste d'amis (fil et recommandations : étape 6b). */
export const load: PageServerLoad = async ({ locals }) => friendsPage(locals.user!.id);
