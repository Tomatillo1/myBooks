/**
 * Côté navigateur : création / modification / suppression de dossiers.
 */
import { FOLDER_COLORS, type FolderSummary, type FolderIcon, type Visibility } from '$lib/books';

export type FolderDraft = {
	name: string;
	icon: FolderIcon;
	color: string;
	visibility: Visibility;
	/** null = retirer l'image ; absent = inchangée */
	imageId?: string | null;
};

async function send(url: string, method: string, body?: unknown) {
	const r = await fetch(url, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body ? JSON.stringify(body) : undefined
	});
	if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Erreur');
	return r.json();
}

export async function createFolder(d: FolderDraft): Promise<FolderSummary> {
	return (await send('/dossiers/gerer', 'POST', d)).folder;
}
export const updateFolder = (id: string, d: FolderDraft) => send(`/dossiers/${id}`, 'PATCH', d);
export const deleteFolder = (id: string) => send(`/dossiers/${id}`, 'DELETE');

/** Couleur d'un nouveau dossier : la suivante de la palette. */
export const nextColor = (n: number) => FOLDER_COLORS[n % FOLDER_COLORS.length];
