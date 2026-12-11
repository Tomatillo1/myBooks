import { describe, expect, it } from 'vitest';
import {
	challengePace,
	computeStats,
	daysBetween,
	formatRating,
	formatSpan,
	genresOf,
	isDay,
	todayParis,
	type FinishedRow
} from './reading';

const book = (id: string, extra: Partial<FinishedRow['book']> = {}): FinishedRow['book'] => ({
	id,
	title: `Livre ${id}`,
	authors: ['Frank Herbert'],
	year: null,
	coverUrl: null,
	isbn13: null,
	pageCount: 100,
	categories: [],
	...extra
});

describe('dates', () => {
	it('valide les dates du calendrier', () => {
		expect(isDay('2026-02-28')).toBe(true);
		expect(isDay('2026-02-30')).toBe(false);
		expect(isDay('26-2-1')).toBe(false);
	});
	it('jour à Paris (minuit passé à Paris, pas encore en UTC)', () => {
		expect(todayParis(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
	});
	it('durée bornes comprises', () => {
		expect(daysBetween('2026-11-03', '2026-11-12')).toBe(10);
		expect(daysBetween('2026-11-03', '2026-11-03')).toBe(1);
	});
	it('affiche les périodes de lecture', () => {
		expect(formatSpan({ startedAt: '2026-11-03', finishedAt: '2026-11-12' })).toBe(
			'3 → 12 nov. 2026'
		);
		expect(formatSpan({ startedAt: '2026-10-28', finishedAt: '2026-11-03' })).toBe(
			'28 oct. → 3 nov. 2026'
		);
		expect(formatSpan({ startedAt: null, finishedAt: '2015-07-14' })).toBe('fini le 14 juil. 2015');
		expect(formatSpan({ startedAt: '2026-11-03', finishedAt: null })).toBe(
			'en cours depuis le 3 nov. 2026'
		);
	});
	it('note sur 5', () => {
		expect(formatRating(7)).toBe('3,5');
		expect(formatRating(10)).toBe('5');
	});
});

describe('défi', () => {
	it('avance / retard', () => {
		// Mi-année (2 juillet) avec 30 livres : ~15 attendus
		expect(challengePace(18, 30, '2026-07-02').diff).toBe(3);
		expect(challengePace(10, 30, '2026-07-02').diff).toBe(-5);
		expect(challengePace(30, 30, '2026-12-01').done).toBe(true);
	});
});

describe('genres', () => {
	it('catégories Google traduites, mots-clés libres ignorés', () => {
		expect(
			genresOf([
				'Fiction / Fantasy / General',
				'Juvenile Fiction / Action & Adventure / General',
				'wizards'
			])
		).toEqual(['Fantasy', 'Aventure']);
		expect(genresOf(['Fiction / General'])).toEqual(['Roman']);
	});
});

describe('statistiques', () => {
	const rows: FinishedRow[] = [
		{
			book: book('a', { pageCount: 400 }),
			startedAt: '2026-01-01',
			finishedAt: '2026-01-10',
			rating: 9
		},
		{ book: book('b', { pageCount: 200 }), startedAt: null, finishedAt: '2026-03-05', rating: 6 },
		{
			book: book('a', { pageCount: 400 }),
			startedAt: '2026-03-01',
			finishedAt: '2026-03-20',
			rating: 9
		},
		{
			book: book('c', { authors: ['Max Gallo'] }),
			startedAt: null,
			finishedAt: '2025-06-01',
			rating: null
		}
	];
	it('une année', () => {
		const s = computeStats(rows, 2026);
		expect(s.count).toBe(3);
		expect(s.pages).toBe(1000);
		expect(s.avgRating).toBe(3.8); // (4,5 + 3) / 2 — la relecture ne compte pas double
		expect(s.longest?.pages).toBe(400);
		expect(s.avgDays).toBe(15); // (10 + 20) / 2
		expect(s.bars).toHaveLength(12);
		expect(s.bars[2].count).toBe(2);
		expect(s.authors[0]).toEqual({ name: 'Frank Herbert', count: 2 });
		expect(s.ratings.find((r) => r.stars === 4)?.count).toBe(1);
		expect(s.years).toEqual([2026, 2025]);
	});
	it('depuis toujours : une barre par année', () => {
		const s = computeStats(rows, null);
		expect(s.count).toBe(4);
		expect(s.bars.map((b) => b.title)).toEqual(['2025', '2026']);
	});
});
