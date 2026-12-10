import { describe, expect, it } from 'vitest';
import {
	entrySchema,
	loginSchema,
	parseExplore,
	parseList,
	profileSchema,
	registerSchema,
	resetTokenSchema
} from './validation';

describe('validation des entrées', () => {
	it("normalise l'email (minuscules, espaces)", () => {
		const r = loginSchema.parse({ email: '  Toi@Exemple.FR ', password: 'x' });
		expect(r.email).toBe('toi@exemple.fr');
	});

	it('inscription : pseudo et confirmation obligatoires', () => {
		const ok = {
			username: 'BrickMaster',
			email: 'a@b.fr',
			password: 'Brique123',
			confirm: 'Brique123'
		};
		expect(registerSchema.safeParse(ok).success).toBe(true);
		expect(registerSchema.safeParse({ ...ok, username: 'ab' }).success).toBe(false);
		expect(registerSchema.safeParse({ ...ok, username: '<script>' }).success).toBe(false);
		expect(registerSchema.safeParse({ ...ok, confirm: 'Autre1234' }).success).toBe(false);
	});

	it('profil : mot de passe vide = pas de changement', () => {
		const r = profileSchema.parse({ username: 'Brick_Queen', email: 'a@b.fr' });
		expect(r.newPassword).toBe('');
	});

	it('jeton de réinitialisation : format strict', () => {
		expect(resetTokenSchema.safeParse('a'.repeat(43)).success).toBe(true);
		expect(resetTokenSchema.safeParse('../../etc').success).toBe(false);
	});
});

describe('validation des livres', () => {
	it('place d’un livre : identifiant et statut contrôlés', () => {
		const ok = { bookId: 'g_abcd1234', status: 'EN_COURS', owned: true, wishlist: false };
		expect(entrySchema.safeParse(ok).success).toBe(true);
		expect(entrySchema.safeParse({ ...ok, status: null }).success).toBe(true);
		expect(entrySchema.safeParse({ ...ok, status: 'PRETE' }).success).toBe(false);
		expect(entrySchema.safeParse({ ...ok, bookId: 'x' }).success).toBe(false);
	});

	it('filtres de liste : valeurs invalides remplacées par les valeurs par défaut', () => {
		const f = parseList(new URLSearchParams('vue=lu&sort=n_importe&order=asc&q=  dune '));
		expect(f).toMatchObject({ view: 'lu', sort: 'added', order: 'asc', q: 'dune' });
		expect(parseList(new URLSearchParams('vue=pirate')).view).toBe('tous');
	});

	it('Explorer : français et pertinence par défaut', () => {
		expect(parseExplore(new URLSearchParams('q=dune'))).toEqual({
			q: 'dune',
			type: 'all',
			lang: 'fr',
			sort: 'relevance'
		});
	});
});
