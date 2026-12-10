/**
 * Règles et formats partagés client / serveur (aucune dépendance serveur).
 */
const int = new Intl.NumberFormat('fr-FR');

/** 8432 → « 8 432 » */
export const formatInt = (n: number) => int.format(n);
/** « 0 livre », « 1 livre », « 12 livres » */
export const formatBooks = (n: number) => `${formatInt(n)} ${n > 1 ? 'livres' : 'livre'}`;

export function initials(username: string): string {
	const parts = username
		.replace(/[_\d]+/g, ' ')
		.trim()
		.split(/\s+|(?=[A-Z])/)
		.filter(Boolean);
	const s = (parts[0]?.[0] ?? username[0] ?? '?') + (parts[1]?.[0] ?? '');
	return s.toUpperCase();
}
