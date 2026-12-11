import { fail } from '@sveltejs/kit';
import { processAvatar } from '$lib/server/avatar';
import { DomainError } from '$lib/server/errors';
import { rateLimit } from '$lib/server/rate-limit';
import { removeAvatar, setAvatar } from '$lib/server/services/profile';
import { profileSummary } from '$lib/server/services/reading';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	summary: await profileSummary(locals.user!.id)
});

export const actions: Actions = {
	avatar: async ({ request, locals }) => {
		const user = locals.user!;
		if (!(await rateLimit(`avatar:${user.id}`, 10, 60 * 60 * 1000)))
			return fail(429, {
				scope: 'avatar',
				message: 'Trop de changements d’avatar. Réessaie plus tard.'
			});
		// Refus précoce des corps trop gros (avant lecture complète)
		const len = Number(request.headers.get('content-length') ?? 0);
		if (len > 2.5 * 1024 * 1024)
			return fail(413, { scope: 'avatar', message: 'Image trop lourde (2 Mo maximum)' });
		const data = await request.formData();
		const file = data.get('avatar');
		if (data.get('remove') === '1') {
			await removeAvatar(user.id);
			return { scope: 'avatar', saved: true };
		}
		try {
			if (!(file instanceof File)) throw new DomainError(400, 'Aucune image reçue');
			const { data: bytes, mime } = await processAvatar(file);
			await setAvatar(user.id, bytes, mime);
		} catch (e) {
			if (e instanceof DomainError) return fail(e.status, { scope: 'avatar', message: e.message });
			throw e;
		}
		return { scope: 'avatar', saved: true };
	}
};
