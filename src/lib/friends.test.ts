import { describe, expect, it } from 'vitest';
import { timeAgo } from './friends';

describe('timeAgo', () => {
	const now = Date.parse('2026-12-14T15:00:00Z');
	it('minutes, heures, hier, jours, date', () => {
		expect(timeAgo('2026-12-14T14:59:40Z', now)).toBe('à l’instant');
		expect(timeAgo('2026-12-14T14:40:00Z', now)).toBe('il y a 20 min');
		expect(timeAgo('2026-12-14T11:00:00Z', now)).toBe('il y a 4 h');
		expect(timeAgo('2026-12-13T09:00:00Z', now)).toBe('hier');
		expect(timeAgo('2026-12-10T09:00:00Z', now)).toBe('il y a 5 j');
		expect(timeAgo('2026-11-12T09:00:00Z', now)).toBe('12 nov.');
	});
});
