/**
 * Sagas via Wikidata (gratuit, sans clé) : une œuvre a une propriété « fait partie de la série » (P179)
 * avec son numéro de tome (P1545). Lent (1 à 15 s) et parfois en panne : le résultat est gardé en base.
 */
import { normalize } from './fuzzy';

const UA = 'myBooks/1.0 (https://mybooks-tomatillo.vercel.app)';
const TIMEOUT = 12_000;

async function wd(url: string): Promise<unknown> {
	const r = await fetch(url, {
		headers: { 'User-Agent': UA, Accept: 'application/json' },
		signal: AbortSignal.timeout(TIMEOUT)
	});
	if (!r.ok) throw new Error(`Wikidata : HTTP ${r.status}`);
	return r.json();
}

type Binding = Record<string, { value: string } | undefined>;

async function sparql(query: string): Promise<Binding[]> {
	const d = (await wd(
		`https://query.wikidata.org/sparql?${new URLSearchParams({ query, format: 'json' })}`
	)) as { results: { bindings: Binding[] } };
	return d.results.bindings;
}

const qid = (uri?: string) => uri?.split('/').pop() ?? '';
const isQid = (s: string) => /^Q\d+$/.test(s);

/** Nom de famille de l'auteur (« J. K. Rowling » → « rowling »). */
export const surname = (author: string) => normalize(author).split(' ').at(-1) ?? '';

/**
 * Variantes de titre à chercher : « Harry Potter, Tome 5, Harry Potter et l'ordre du Phénix »
 * → le titre entier, « Harry Potter et l'ordre du Phénix », etc.
 */
export function titleVariants(title: string): string[] {
	const cleaned = title
		.replace(/\b(tome|t\.|volume|vol\.|livre|n°|no\.?)\s*\d+\b/gi, ' ')
		.replace(/\(\s*\)/g, ' ');
	const parts = cleaned
		.split(/\s[-–—:]\s|,|:|\(|\)/)
		.map((p) => p.trim())
		.filter((p) => p.length >= 3);
	const longest = [...parts].sort((a, b) => b.length - a.length)[0];
	return [...new Set([title.trim(), longest, parts.at(-1)].filter((x): x is string => !!x))].slice(
		0,
		3
	);
}

async function searchItems(text: string): Promise<string[]> {
	const d = (await wd(
		`https://www.wikidata.org/w/api.php?${new URLSearchParams({
			action: 'wbsearchentities',
			search: text,
			language: 'fr',
			uselang: 'fr',
			type: 'item',
			limit: '7',
			format: 'json'
		})}`
	)) as { search?: { id: string }[] };
	return (d.search ?? []).map((x) => x.id);
}

export type FoundSaga = { qid: string; name: string; position: number | null };

/**
 * Saga d'un livre (titre + auteurs), ou null s'il n'en fait pas partie.
 * Tous les auteurs comptent : les éditions illustrées citent souvent l'illustrateur en premier.
 */
export async function findSaga(title: string, authors: string[]): Promise<FoundSaga | null> {
	const lists = await Promise.all(titleVariants(title).map((t) => searchItems(t).catch(() => [])));
	// Ordre de pertinence : premier résultat de chaque variante d'abord
	const ids: string[] = [];
	for (let i = 0; i < 7; i++)
		for (const l of lists) if (l[i] && !ids.includes(l[i])) ids.push(l[i]);
	if (!ids.length) return null;
	const rows = await sparql(`
		SELECT ?w ?s ?sLabel ?ord ?aLabel WHERE {
			VALUES ?w { ${ids
				.slice(0, 15)
				.map((i) => `wd:${i}`)
				.join(' ')} }
			?w p:P179 ?st. ?st ps:P179 ?s.
			OPTIONAL { ?st pq:P1545 ?ord. }
			OPTIONAL { ?w wdt:P50 ?a. }
			SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en,mul". }
		}`);
	const names = authors.map(surname).filter((x) => x.length > 1);
	for (const id of ids) {
		const mine = rows.filter((r) => qid(r.w?.value) === id);
		if (!mine.length) continue;
		// Même auteur (évite les jeux vidéo, films… qui portent le même titre)
		const authorOk =
			!names.length ||
			mine.some((r) => names.some((n) => normalize(r.aLabel?.value ?? '').includes(n)));
		if (!authorOk) continue;
		const r = mine[0];
		const ord = Number(r.ord?.value);
		return {
			qid: qid(r.s?.value),
			name: r.sLabel?.value ?? '',
			position: Number.isInteger(ord) && ord >= 1 ? ord : null
		};
	}
	return null;
}

export type WdVolume = { position: number; title: string; year: string | null; wikidataId: string };

/** Tomes numérotés d'une saga, dans l'ordre (un seul par numéro). */
export async function sagaVolumes(
	sagaQid: string
): Promise<{ name: string; author: string | null; volumes: WdVolume[] }> {
	const rows = await sparql(`
		SELECT ?m ?mLabel ?fr ?ord ?date ?aLabel ?sLabel WHERE {
			BIND(wd:${sagaQid} AS ?s)
			?m p:P179 ?st. ?st ps:P179 ?s. ?st pq:P1545 ?ord.
			?m wdt:P50 ?a.
			OPTIONAL { ?m wdt:P577 ?date. }
			OPTIONAL { ?m rdfs:label ?fr. FILTER(LANG(?fr) = "fr") }
			SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en,mul". }
		} LIMIT 600`);
	const byPos = new Map<number, WdVolume & { fr: boolean }>();
	const authors = new Map<string, number>();
	let name = '';
	for (const r of rows) {
		const pos = Number(r.ord?.value);
		const title = r.mLabel?.value ?? '';
		if (!Number.isInteger(pos) || pos < 1 || !title || isQid(title)) continue;
		if (r.sLabel?.value && !isQid(r.sLabel.value)) name = r.sLabel.value;
		const a = r.aLabel?.value;
		if (a && !isQid(a)) authors.set(a, (authors.get(a) ?? 0) + 1);
		const year = r.date?.value?.slice(0, 4) ?? null;
		const prev = byPos.get(pos);
		if (!prev)
			byPos.set(pos, { position: pos, title, year, wikidataId: qid(r.m?.value), fr: !!r.fr });
		else if (year && (!prev.year || year < prev.year)) prev.year = year;
	}
	let all = [...byPos.values()].sort((a, b) => a.position - b.position);
	// Saga surtout traduite : on ignore les « tomes » sans titre français (découpages étrangers)
	if (all.filter((v) => v.fr).length > all.length / 2) all = all.filter((v) => v.fr);
	const volumes: WdVolume[] = all.map((v) => ({
		position: v.position,
		title: v.title,
		year: v.year,
		wikidataId: v.wikidataId
	}));
	if (!name) name = commonPrefix(volumes.map((v) => v.title)) || volumes[0]?.title || 'Saga';
	const author = [...authors.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
	return { name, author, volumes };
}

/** « Harry Potter à l'école… », « Harry Potter et la… » → « Harry Potter ». */
export function commonPrefix(titles: string[]): string {
	if (titles.length < 2) return '';
	const words = titles.map((t) => t.split(/\s+/));
	const out: string[] = [];
	for (let i = 0; ; i++) {
		const w = words[0][i];
		if (!w || words.some((x) => x[i]?.toLowerCase() !== w.toLowerCase())) break;
		out.push(w);
	}
	return out
		.join(' ')
		.replace(/[\s,:–—-]+(et|à|de|du|des|la|le|les|l'|the|and|of)?$/i, '')
		.trim();
}
