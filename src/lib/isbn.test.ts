import { describe, expect, it } from 'vitest';
import { isIsbn13, toIsbn13 } from './isbn';

describe('isbn', () => {
	it('valide la clé de contrôle', () => {
		expect(isIsbn13('9782070612758')).toBe(true);
		expect(isIsbn13('9782070612759')).toBe(false);
		// Un code-barres de produit qui n'est pas un livre
		expect(isIsbn13('3017620422003')).toBe(false);
	});
	it('normalise les saisies et convertit l’ISBN-10', () => {
		expect(toIsbn13('978-2-07-061275-8')).toBe('9782070612758');
		expect(toIsbn13('2-07-061275-9')).toBe('9782070612758');
		expect(toIsbn13('0-8044-2957-X')).toBe('9780804429573');
		expect(toIsbn13('2070612759 ')).toBe('9782070612758');
		expect(toIsbn13('2070612751')).toBeNull();
		expect(toIsbn13('abc')).toBeNull();
	});
});
