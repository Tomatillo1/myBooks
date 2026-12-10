import { describe, expect, it } from 'vitest';
import { commonPrefix, surname, titleVariants } from './wikidata';

describe('sagas (Wikidata)', () => {
	it('variantes de titre : sans « Tome N », partie la plus longue', () => {
		const v = titleVariants("Harry Potter, Tome 5, Harry Potter et l'ordre du Phénix");
		expect(v).toContain("Harry Potter et l'ordre du Phénix");
		expect(titleVariants('Dune - Tome 5 Les Hérétiques de Dune')).toContain(
			'Les Hérétiques de Dune'
		);
		expect(titleVariants('Le Petit Prince')).toEqual(['Le Petit Prince']);
	});

	it('nom de la saga à partir des titres des tomes', () => {
		expect(
			commonPrefix([
				"Harry Potter à l'école des sorciers",
				'Harry Potter et la Chambre des secrets',
				'Harry Potter et le Prisonnier d’Azkaban'
			])
		).toBe('Harry Potter');
		expect(commonPrefix(['Dune', 'Le Messie de Dune'])).toBe('');
	});

	it('nom de famille de l’auteur', () => {
		expect(surname('J. K. Rowling')).toBe('rowling');
		expect(surname('Frank Herbert')).toBe('herbert');
	});
});
