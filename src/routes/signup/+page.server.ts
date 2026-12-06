import { fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { users } from '#lib/server/db/schema.ts';
import { hashPassword } from '#lib/server/auth/password.ts';
import { createSession } from '#lib/server/auth/session.ts';
import { sendConfirmEmail } from '#lib/server/auth/emailLinks.ts';
import { hit, tooMany } from '#lib/server/auth/rateLimit.ts';
import { displayNameProblem, emailProblem, normalizeEmail, passwordProblem } from '#lib/auth/rules.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, '/account');
};

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		const form = await request.formData();
		const email = normalizeEmail(String(form.get('email') ?? ''));
		const displayName = String(form.get('displayName') ?? '').trim();
		const password = String(form.get('password') ?? '');
		const keep = { email, displayName }; // refill the form on errors, never the password

		const problem = emailProblem(email) ?? displayNameProblem(displayName) ?? passwordProblem(password, email);
		if (problem) return fail(400, { ...keep, error: problem });

		const wait = hit(`signup:${getClientAddress()}`, 5, 60);
		if (wait) return fail(429, { ...keep, error: tooMany(wait) });

		const [user] = await db
			.insert(users)
			.values({ email, displayName, passwordHash: await hashPassword(password) })
			.onConflictDoNothing({ target: users.email })
			.returning();
		if (!user) return fail(400, { ...keep, error: 'An account with this email already exists. Try signing in, or reset your password.' });

		await createSession(cookies, user.id);
		await sendConfirmEmail(user, url.origin);
		redirect(303, '/account?welcome=1');
	}
};
