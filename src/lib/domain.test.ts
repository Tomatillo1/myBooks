import { describe, expect, it } from 'vitest';
import { formatBooks, initials } from './domain';

describe('formats', () => {
	it('nombre de livres : singulier jusqu’à 1, pluriel au-delà, espace des milliers', () => {
		expect(formatBooks(0)).toBe('0 livre');
		expect(formatBooks(1)).toBe('1 livre');
		expect(formatBooks(2)).toBe('2 livres');
		expect(formatBooks(1234)).toMatch(/^1\s234 livres$/);
	});

	it('initiales du pseudo', () => {
		expect(initials('Tomatillo')).toBe('T');
		expect(initials('BrickMaster')).toBe('BM');
		expect(initials('jean_paul')).toBe('JP');
	});
});
