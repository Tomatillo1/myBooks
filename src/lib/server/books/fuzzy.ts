/**
 * Recherche tolérante aux fautes : normalisation, distance d'édition et correction d'une requête
 * à partir d'un vocabulaire (titres et auteurs renvoyés par un catalogue plus « souple »).
 */

/** Minuscules, sans accents ni ponctuation : « L'Étranger » → « l etranger ». */
export function normalize(s: string): string {
	return s
		.toLowerCase()
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

export function words(s: string): string[] {
	return normalize(s).split(' ').filter(Boolean);
}

/** Distance de Levenshtein (nombre de lettres à ajouter, retirer ou changer). */
export function levenshtein(a: string, b: string): number {
	if (a === b) return 0;
	if (!a.length) return b.length;
	if (!b.length) return a.length;
	let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const cur = [i];
		for (let j = 1; j <= b.length; j++) {
			cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		}
		prev = cur;
	}
	return prev[b.length];
}

/** Fautes tolérées selon la longueur du mot. */
const maxDistance = (w: string) => (w.length <= 4 ? 1 : 2);

/** Mots « significatifs » de la requête (3 lettres et plus). */
const significant = (q: string) => words(q).filter((w) => w.length >= 3);

/**
 * Les résultats correspondent-ils à la requête ? Vrai si chaque mot significatif apparaît
 * (mot entier ou début de mot) dans au moins un des textes.
 */
export function matchesQuery(q: string, texts: string[]): boolean {
	const qs = significant(q);
	if (!qs.length) return true;
	const vocab = new Set(texts.flatMap(words));
	return qs.every((w) => vocab.has(w) || [...vocab].some((v) => v.startsWith(w)));
}

/**
 * Corrige les mots de la requête absents du vocabulaire par le mot le plus proche.
 * Renvoie la requête corrigée, ou null s'il n'y a rien à corriger.
 */
export function correctQuery(q: string, texts: string[]): string | null {
	const vocab = [...new Set(texts.flatMap(words))];
	if (!vocab.length) return null;
	let changed = false;
	const out = words(q).map((w) => {
		if (w.length < 3 || vocab.includes(w)) return w;
		let best: string | null = null;
		let bestD = maxDistance(w) + 1;
		for (const v of vocab) {
			if (Math.abs(v.length - w.length) > 2) continue;
			const d = levenshtein(w, v);
			if (d < bestD) {
				best = v;
				bestD = d;
			}
		}
		if (best && best !== w) {
			changed = true;
			return best;
		}
		return w;
	});
	return changed ? out.join(' ') : null;
}

/** ISBN-10 ou ISBN-13 (tirets et espaces ignorés) → chiffres seuls, sinon null. */
export function asIsbn(q: string): string | null {
	const d = q.replace(/[\s-]/g, '');
	return /^(97[89]\d{10}|\d{9}[\dXx])$/.test(d) ? d.toUpperCase() : null;
}
