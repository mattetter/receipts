import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { users } from '#lib/server/db/schema.ts';
import { burnTime, verifyPassword } from '#lib/server/auth/password.ts';
import { createSession } from '#lib/server/auth/session.ts';
import { hit, tooMany } from '#lib/server/auth/rateLimit.ts';
import { normalizeEmail, safeNext } from '#lib/auth/rules.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user) redirect(303, safeNext(url.searchParams.get('next')));
};

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		const form = await request.formData();
		const email = normalizeEmail(String(form.get('email') ?? ''));
		const password = String(form.get('password') ?? '');

		// Limit guessing both from one address and against one account.
		const wait = hit(`signin-ip:${getClientAddress()}`, 20, 15) || hit(`signin-email:${email}`, 10, 15);
		if (wait) return fail(429, { email, error: tooMany(wait) });

		const [user] = await db.select().from(users).where(eq(users.email, email));
		if (!user) await burnTime(password);
		if (!user || !(await verifyPassword(user.passwordHash, password))) {
			// Same message either way, so the form doesn't reveal which emails have accounts.
			return fail(400, { email, error: 'That email and password don’t match an account.' });
		}

		await createSession(cookies, user.id);
		redirect(303, safeNext(url.searchParams.get('next')));
	}
};
