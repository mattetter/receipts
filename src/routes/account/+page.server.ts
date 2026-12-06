import { fail } from '@sveltejs/kit';
import { requireUser } from '#lib/server/auth/guard.ts';
import { sendConfirmEmail } from '#lib/server/auth/emailLinks.ts';
import { hit, tooMany } from '#lib/server/auth/rateLimit.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const user = requireUser(locals, url);
	return { email: user.email, displayName: user.displayName, verified: user.verified, welcome: url.searchParams.has('welcome') };
};

export const actions: Actions = {
	resend: async ({ locals, url }) => {
		const user = requireUser(locals, url);
		if (user.verified) return { sent: false };
		const wait = hit(`resend:${user.id}`, 3, 60);
		if (wait) return fail(429, { error: tooMany(wait) });
		await sendConfirmEmail(user, url.origin);
		return { sent: true };
	}
};
