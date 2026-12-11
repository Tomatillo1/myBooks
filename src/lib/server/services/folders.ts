/**
 * Dossiers perso : liste, création, modification, suppression.
 * Toujours limités à l'utilisateur connecté ; supprimer un dossier ne supprime pas ses livres,
 * sauf ceux qui n'avaient plus que ce dossier pour rester dans la bibliothèque.
 */
import type { FolderSummary } from '$lib/books';
import { DomainError } from '$lib/server/errors';
import { dropImage, imageUrl, ownImage } from '$lib/server/images';
import { prisma } from '$lib/server/prisma';
import type { z } from 'zod';
import type { folderSchema } from '$lib/server/validation';

export type FolderInput = z.infer<typeof folderSchema>;

const MAX_FOLDERS = 100;

export async function listFolders(userId: string): Promise<FolderSummary[]> {
	const rows = await prisma.folder.findMany({
		where: { userId },
		orderBy: { createdAt: 'asc' },
		select: {
			id: true,
			name: true,
			icon: true,
			color: true,
			visibility: true,
			imageId: true,
			_count: { select: { books: true } }
		}
	});
	return rows.map(({ _count, imageId, ...f }) => ({
		...f,
		imageId,
		imageUrl: imageId ? imageUrl(imageId) : null,
		count: _count.books
	}));
}

export async function getFolder(userId: string, id: string): Promise<FolderSummary | null> {
	return (await listFolders(userId)).find((f) => f.id === id) ?? null;
}

export async function createFolder(userId: string, input: FolderInput): Promise<FolderSummary> {
	if ((await prisma.folder.count({ where: { userId } })) >= MAX_FOLDERS)
		throw new DomainError(409, `${MAX_FOLDERS} dossiers maximum`);
	const imageId = await ownImage(userId, input.imageId, 'FOLDER');
	const f = await prisma.folder.create({
		data: { userId, ...input, imageId },
		select: { id: true, name: true, icon: true, color: true, visibility: true }
	});
	return { ...f, imageId, imageUrl: imageId ? imageUrl(imageId) : null, count: 0 };
}

export async function updateFolder(userId: string, id: string, input: FolderInput) {
	const before = await prisma.folder.findFirst({
		where: { id, userId },
		select: { imageId: true }
	});
	if (!before) throw new DomainError(404, 'Dossier introuvable');
	const imageId =
		input.imageId === undefined || input.imageId === before.imageId
			? before.imageId
			: await ownImage(userId, input.imageId, 'FOLDER');
	await prisma.folder.update({ where: { id }, data: { ...input, imageId } });
	if (before.imageId !== imageId) await dropImage(userId, before.imageId);
}

export async function deleteFolder(userId: string, id: string) {
	const folder = await prisma.folder.findFirst({
		where: { id, userId },
		select: { id: true, imageId: true }
	});
	if (!folder) throw new DomainError(404, 'Dossier introuvable');
	await prisma.$transaction(async (tx) => {
		await tx.folder.delete({ where: { id } });
		// Livres qui ne tenaient dans la bibliothèque que par ce dossier
		await tx.userBook.deleteMany({
			where: { userId, status: null, owned: false, wishlist: false, folders: { none: {} } }
		});
	});
	await dropImage(userId, folder.imageId);
}

/** Ne garde que les dossiers qui appartiennent bien à l'utilisateur. */
export async function ownFolderIds(userId: string, ids: string[]): Promise<string[]> {
	if (!ids.length) return [];
	const rows = await prisma.folder.findMany({
		where: { userId, id: { in: ids } },
		select: { id: true }
	});
	return rows.map((r) => r.id);
}
