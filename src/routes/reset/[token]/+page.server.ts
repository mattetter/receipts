// Step 2 of a password reset: the link from the email. Choosing a new password signs out
// every other session and signs you in here.
import { fail, redirect } from '@sveltejs/kit';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { users } from '#lib/server/db/schema.ts';
import { peekLink, useLink } from '#lib/server/auth/emailLinks.ts';
import { hashPassword } from '#lib/server/auth/password.ts';
import { createSession, endAllSessions } from '#lib/server/auth/session.ts';
import { passwordProblem } from '#lib/auth/rules.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => ({
	valid: (await peekLink(params.token, 'reset_password')) !== null
});

export const actions: Actions = {
	default: async ({ request, params, cookies }) => {
		const password = String((await request.formData()).get('password') ?? '');
		const link = await peekLink(params.token, 'reset_password');
		if (!link) return fail(400, { error: 'This link has expired or was already used. Ask for a new one.' });
		const problem = passwordProblem(password, link.email);
		if (problem) return fail(400, { error: problem });

		if (!(await useLink(params.token, 'reset_password'))) return fail(400, { error: 'This link was already used.' });
		await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, link.userId));
		// The reset proved they can read that inbox, so it also confirms the address.
		await db
			.update(users)
			.set({ emailVerifiedAt: new Date() })
			.where(and(eq(users.id, link.userId), eq(users.email, link.email), isNull(users.emailVerifiedAt)));
		await endAllSessions(link.userId);
		await createSession(cookies, link.userId);
		redirect(303, '/account');
	}
};
