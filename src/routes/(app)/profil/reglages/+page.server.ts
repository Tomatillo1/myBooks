import { fail, redirect } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { rateLimit } from '$lib/server/rate-limit';
import { SESSION_COOKIE } from '$lib/server/auth/session';
import { deleteAccount, updateProfile } from '$lib/server/services/profile';
import {
	deleteAccountSchema,
	fieldErrors,
	formToObject,
	profileSchema
} from '$lib/server/validation';
import type { Actions } from './$types';

export const actions: Actions = {
	update: async ({ request, locals }) => {
		const user = locals.user!;
		const raw = formToObject(await request.formData());
		const values = { username: raw.username ?? '', email: raw.email ?? '' };
		const parsed = profileSchema.safeParse(raw);
		if (!parsed.success)
			return fail(400, { scope: 'update', values, errors: fieldErrors(parsed.error) });
		if (!(await rateLimit(`profile:${user.id}`, 10, 15 * 60 * 1000))) {
			return fail(429, {
				scope: 'update',
				values,
				errors: { form: 'Trop de tentatives. Réessaie dans quelques minutes.' } as Record<
					string,
					string
				>
			});
		}
		const errors = await updateProfile(user.id, parsed.data, locals.sessionToken);
		if (errors) return fail(400, { scope: 'update', values, errors });
		return { scope: 'update', saved: true };
	},

	delete: async ({ request, locals, cookies }) => {
		const user = locals.user!;
		const parsed = deleteAccountSchema.safeParse(formToObject(await request.formData()));
		if (!parsed.success) return fail(400, { scope: 'delete', message: 'Mot de passe requis' });
		if (!(await rateLimit(`delete:${user.id}`, 5, 15 * 60 * 1000)))
			return fail(429, { scope: 'delete', message: 'Trop de tentatives.' });
		try {
			await deleteAccount(user.id, parsed.data.password);
		} catch (e) {
			if (e instanceof DomainError) return fail(e.status, { scope: 'delete', message: e.message });
			throw e;
		}
		cookies.delete(SESSION_COOKIE, { path: '/' });
		redirect(303, '/login');
	}
};
