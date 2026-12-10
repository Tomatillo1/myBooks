import { describe, expect, it } from 'vitest';
import { BOOK_ID_RE, babelioLink, isKept, shopLinks } from './books';

describe('règles des livres', () => {
	it('un livre reste dans la bibliothèque avec un statut, Possédé ou Wishlist', () => {
		expect(isKept({ status: null, owned: false, wishlist: false, folders: [] })).toBe(false);
		expect(isKept({ status: 'LU', owned: false, wishlist: false, folders: [] })).toBe(true);
		expect(isKept({ status: null, owned: true, wishlist: false, folders: [] })).toBe(true);
		expect(isKept({ status: null, owned: false, wishlist: true, folders: [] })).toBe(true);
		expect(isKept({ status: null, owned: false, wishlist: false, folders: ['c1'] })).toBe(true);
	});

	it('identifiants de livres acceptés dans les adresses', () => {
		expect(BOOK_ID_RE.test('g_zyTCAlFPjgYC')).toBe(true);
		expect(BOOK_ID_RE.test('ol_OL82563W')).toBe(true);
		expect(BOOK_ID_RE.test('../etc/passwd')).toBe(false);
		expect(BOOK_ID_RE.test('g_')).toBe(false);
	});

	it('liens d’achat et Babelio : par ISBN, sinon titre + auteur', () => {
		const withIsbn = { isbn13: '9782070584642', title: 'Harry Potter', authors: ['J.K. Rowling'] };
		expect(shopLinks(withIsbn).map((s) => s.label)).toEqual(['Fnac', 'Cultura', 'Amazon']);
		expect(shopLinks(withIsbn)[0].href).toContain('9782070584642');
		expect(babelioLink({ title: 'Dune', authors: ['Frank Herbert'] })).toContain(
			'site%3Ababelio.com%20Dune%20Frank%20Herbert'
		);
	});
});
