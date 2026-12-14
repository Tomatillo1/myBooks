import { listFolders } from '$lib/server/services/folders';
import { pendingCount } from '$lib/server/services/friends';
import { unseenRecos } from '$lib/server/services/social';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const user = locals.user!; // garanti par hooks.server.ts
	const [folders, friendRequests, newRecos] = await Promise.all([
		listFolders(user.id),
		pendingCount(user.id),
		unseenRecos(user.id)
	]);
	return {
		user: {
			username: user.username,
			email: user.email,
			createdAt: user.createdAt,
			avatarVersion: user.avatarVersion,
			/** Réglages › « Modifier les sagas » */
			sagaEdit: user.sagaEdit
		},
		// Mes dossiers : pastilles de la feuille d'ajout, tuiles de la bibliothèque
		folders,
		// Pastille de l'onglet Amis : demandes d'ami reçues + recommandations pas encore vues
		friendRequests,
		newRecos
	};
};
