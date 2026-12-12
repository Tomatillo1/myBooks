/**
 * Saga « effective » de mes livres : ma correction (UserBookSaga) si elle existe, sinon la détection
 * automatique partagée (BookSaga). Nom et nombre de tomes : mes réglages (UserSaga), sinon ceux de la
 * saga. Mes corrections ne changent rien pour les autres comptes.
 */
import { Prisma } from '../../../../generated/client';
import { prisma } from '$lib/server/prisma';

/** Mes livres avec leur saga effective (à mettre dans un FROM (…) l). */
export const myLinksSql = (userId: string) => Prisma.sql`
	SELECT ub."bookId", ub.status::text AS status, ub.owned, ub.wishlist,
		CASE WHEN o."userId" IS NULL THEN bs."sagaId" ELSE o."sagaId" END AS "sagaId",
		CASE WHEN o."userId" IS NULL THEN bs.position ELSE o.position END AS position,
		(o."userId" IS NOT NULL) AS corrected
	FROM "UserBook" ub
	LEFT JOIN "UserBookSaga" o ON o."userId" = ub."userId" AND o."bookId" = ub."bookId"
	LEFT JOIN "BookSaga" bs ON bs."bookId" = ub."bookId"
	WHERE ub."userId" = ${userId}`;

export type MyLink = {
	bookId: string;
	status: string | null;
	owned: boolean;
	wishlist: boolean;
	sagaId: string;
	position: number;
	corrected: boolean;
};

/** Mes livres rangés dans ces sagas (avec un n° de tome). */
export async function myLinks(userId: string, sagaIds?: string[]): Promise<MyLink[]> {
	if (sagaIds && !sagaIds.length) return [];
	const filter = sagaIds ? Prisma.sql`AND l."sagaId" = ANY(${sagaIds})` : Prisma.empty;
	return prisma.$queryRaw<MyLink[]>`
		SELECT l.* FROM (${myLinksSql(userId)}) l
		WHERE l."sagaId" IS NOT NULL AND l.position IS NOT NULL ${filter}
		ORDER BY l.position`;
}

/** Saga effective d'un de mes livres (null = pas de saga ; undefined = pas encore de correction). */
export async function myOverride(userId: string, bookId: string) {
	const o = await prisma.userBookSaga.findUnique({
		where: { userId_bookId: { userId, bookId } },
		select: { sagaId: true, position: true }
	});
	return o ?? undefined;
}

export type SagaMeta = {
	id: string;
	name: string;
	author: string | null;
	/** Nombre de tomes affiché (mon réglage, sinon la saga), jamais moins que mon plus grand tome */
	total: number;
	/** Valeurs de la détection automatique (pour « Revenir à… ») */
	autoName: string;
	autoTotal: number;
	/** Saga créée par moi */
	mine: boolean;
	/** J'ai changé son nom ou son nombre de tomes */
	custom: boolean;
};

/** Nom et nombre de tomes de ces sagas, vus par moi. maxPos : mon plus grand tome par saga. */
export async function sagaMeta(
	userId: string,
	ids: string[],
	maxPos: Record<string, number> = {}
): Promise<Map<string, SagaMeta>> {
	if (!ids.length) return new Map();
	const sagas = await prisma.saga.findMany({
		where: { id: { in: ids } },
		select: {
			id: true,
			name: true,
			author: true,
			total: true,
			ownerId: true,
			userSagas: { where: { userId }, select: { name: true, total: true } }
		}
	});
	return new Map(
		sagas.map((s) => {
			const pref = s.userSagas[0];
			return [
				s.id,
				{
					id: s.id,
					name: pref?.name ?? s.name,
					author: s.author,
					total: Math.max(pref?.total ?? s.total, maxPos[s.id] ?? 0, 1),
					autoName: s.name,
					autoTotal: s.total,
					mine: s.ownerId === userId,
					custom: !!(pref && (pref.name || pref.total))
				}
			];
		})
	);
}

/** Plus grand n° de tome par saga parmi des liens. */
export function maxPositions(links: { sagaId: string; position: number }[]) {
	const out: Record<string, number> = {};
	for (const l of links) out[l.sagaId] = Math.max(out[l.sagaId] ?? 0, l.position);
	return out;
}

/** Mes sagas (au moins un de mes livres, ou créées par moi) : choix pour ranger un livre. */
export async function mySagaChoices(userId: string) {
	const [links, owned] = await Promise.all([
		myLinks(userId),
		prisma.saga.findMany({ where: { ownerId: userId }, select: { id: true } })
	]);
	const ids = [...new Set([...links.map((l) => l.sagaId), ...owned.map((s) => s.id)])];
	const meta = await sagaMeta(userId, ids, maxPositions(links));
	return [...meta.values()]
		.map((m) => ({ id: m.id, name: m.name, author: m.author, total: m.total }))
		.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
