import { listFolders } from '$lib/server/services/folders';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const user = locals.user!; // garanti par hooks.server.ts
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
		folders: await listFolders(user.id)
	};
};
