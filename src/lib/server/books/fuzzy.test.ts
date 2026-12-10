import { describe, expect, it } from 'vitest';
import { asIsbn, correctQuery, levenshtein, matchesQuery, normalize } from './fuzzy';

describe('recherche tolérante aux fautes', () => {
	it('normalise : minuscules, sans accents ni ponctuation', () => {
		expect(normalize("L'Étranger — Camus")).toBe('l etranger camus');
	});

	it('distance de Levenshtein', () => {
		expect(levenshtein('hary', 'harry')).toBe(1);
		expect(levenshtein('poter', 'potter')).toBe(1);
		expect(levenshtein('dune', 'dune')).toBe(0);
	});

	it('corrige « hary poter » avec le vocabulaire du catalogue', () => {
		const vocab = ['Harry Potter and the Chamber of Secrets', 'J. K. Rowling'];
		expect(correctQuery('hary poter', vocab)).toBe('harry potter');
	});

	it('ne corrige pas une requête déjà juste, ni un mot trop éloigné', () => {
		expect(correctQuery('harry potter', ['Harry Potter'])).toBeNull();
		expect(correctQuery('zzzzzz', ['Harry Potter'])).toBeNull();
	});

	it('vérifie que les résultats correspondent à la requête (début de mot accepté)', () => {
		expect(matchesQuery('harry pot', ['Harry Potter à l’école des sorciers'])).toBe(true);
		expect(matchesQuery('hary poter', ['Harry Potter'])).toBe(false);
		expect(matchesQuery('à', ['Dune'])).toBe(true);
	});

	it('reconnaît les ISBN', () => {
		expect(asIsbn('978-2-07-058464-2')).toBe('9782070584642');
		expect(asIsbn('2070584623')).toBe('2070584623');
		expect(asIsbn('harry')).toBeNull();
	});
});
