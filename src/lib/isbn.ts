/**
 * ISBN : validation (clé de contrôle), conversion ISBN-10 → ISBN-13, affichage.
 * Partagé navigateur / serveur (scanner, ajout manuel).
 */

/** Clé de contrôle d'un EAN-13 / ISBN-13 (12 premiers chiffres). */
function check13(d12: string): number {
	let sum = 0;
	for (let i = 0; i < 12; i++) sum += Number(d12[i]) * (i % 2 ? 3 : 1);
	return (10 - (sum % 10)) % 10;
}

function valid10(d: string): boolean {
	let sum = 0;
	for (let i = 0; i < 10; i++) sum += (d[i] === 'X' ? 10 : Number(d[i])) * (10 - i);
	return sum % 11 === 0;
}

/** ISBN-13 valide (978 / 979 + bonne clé de contrôle) ? */
export function isIsbn13(d: string): boolean {
	return /^97[89]\d{10}$/.test(d) && check13(d.slice(0, 12)) === Number(d[12]);
}

/**
 * Normalise une saisie (espaces, tirets, ISBN-10) en ISBN-13.
 * Renvoie null si ce n'est pas un ISBN valide.
 */
export function toIsbn13(input: string): string | null {
	const d = input.replace(/[\s.-]/g, '').toUpperCase();
	if (/^\d{13}$/.test(d)) return isIsbn13(d) ? d : null;
	if (/^\d{9}[\dX]$/.test(d) && valid10(d)) {
		const d12 = '978' + d.slice(0, 9);
		return d12 + check13(d12);
	}
	return null;
}

/** 9782070612758 → « 978-2-07-061275-8 » serait idéal, mais les tirets dépendent de l'éditeur : on groupe simplement. */
export const formatIsbn = (d: string) =>
	d.length === 13
		? `${d.slice(0, 3)} ${d.slice(3, 4)} ${d.slice(4, 9)} ${d.slice(9, 12)} ${d[12]}`
		: d;
