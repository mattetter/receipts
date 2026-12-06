// Signing out is a POST (the header's button), so a link on another site can't sign you out.
import { redirect } from '@sveltejs/kit';
import { endSession } from '#lib/server/auth/session.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => redirect(303, '/');

export const actions: Actions = {
	default: async ({ cookies }) => {
		await endSession(cookies);
		redirect(303, '/');
	}
};
