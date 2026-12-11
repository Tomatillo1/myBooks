import { describe, expect, it } from 'vitest';
import { flipAuthor, parisDate, parseBabelio, parseSeries, ratingOf, statusOf } from './babelio';

describe('import Babelio', () => {
	it('lit le fichier (guillemets, point-virgule, lignes CRLF)', () => {
		const csv =
			'"ISBN";"Titre";"Auteur";"Editeur";"Date de publication";"Date d`entrée dans Babelio";"Statut";"Note"\r\n' +
			'"9782290403440";"Les Maîtres de Rome, tome 2 : La couronne d\'herbe";"McCullough Colleen";"J\'ai lu";"2024-03-27";"2026-09-27 09:56:32";"A lire";"0.0"\r\n' +
			'"SI47081855249";"Un ""titre""; spécial";"Hergé ";"";"";"2025-07-01 10:00:00";"Lu";"4.5"\r\n';
		const rows = parseBabelio(csv);
		expect(rows).toHaveLength(2);
		expect(rows[0]).toMatchObject({ line: 2, isbn: '9782290403440', author: 'McCullough Colleen' });
		expect(rows[1].title).toBe('Un "titre"; spécial');
		expect(rows[1].author).toBe('Hergé');
		expect(() => parseBabelio('a;b\n1;2')).toThrow(/Babelio/);
	});

	it('remet les auteurs dans l’ordre', () => {
		expect(flipAuthor('McCullough Colleen')).toBe('Colleen McCullough');
		expect(flipAuthor('Saint-Exupéry Antoine de')).toBe('Antoine de Saint-Exupéry');
		expect(flipAuthor('Le Goff Jacques')).toBe('Jacques Le Goff');
		expect(flipAuthor('Curtis Vesta Sarkhosh')).toBe('Vesta Sarkhosh Curtis');
		expect(flipAuthor('Hergé')).toBe('Hergé');
		expect(flipAuthor('De La Fontaine Jean')).toBe('Jean De La Fontaine');
		expect(flipAuthor('Schwaller de Lubicz René Adolphe')).toBe('René Adolphe Schwaller de Lubicz');
		expect(flipAuthor('Roux (II) Georges')).toBe('Georges Roux');
	});

	it('repère la saga dans le titre', () => {
		expect(parseSeries("Fortune de France, tome 8 : L'Enfant Roi")).toEqual({
			series: 'Fortune de France',
			position: 8,
			rest: "L'Enfant Roi"
		});
		expect(parseSeries('Fortune de France, tome 1')).toEqual({
			series: 'Fortune de France',
			position: 1,
			rest: null
		});
		expect(parseSeries('Angélique, tome 1.1 : Marquise des anges')?.position).toBe(1);
		expect(parseSeries('Les Tommyknockers, tome 1 ')?.series).toBe('Les Tommyknockers');
		expect(parseSeries('Le Petit Prince')).toBeNull();
		expect(parseSeries('Les Misérables, tome 1/2')).toBeNull();
	});

	it('convertit notes, statuts et dates', () => {
		expect(ratingOf('0.0')).toBeNull();
		expect(ratingOf('4.5')).toBe(9);
		expect(ratingOf('0.5')).toBe(1);
		expect(ratingOf('5.0')).toBe(10);
		expect(statusOf('A lire').status).toBe('A_LIRE');
		expect(statusOf('En cours').status).toBe('EN_COURS');
		expect(statusOf('Lu').status).toBe('LU');
		expect(statusOf('Pense-bête')).toEqual({ status: null, wishlist: true });
		expect(parisDate('2026-09-27 09:56:32')?.toISOString()).toBe('2026-09-27T07:56:32.000Z');
		expect(parisDate('2025-12-01 10:00:00')?.toISOString()).toBe('2025-12-01T09:00:00.000Z');
	});
});
