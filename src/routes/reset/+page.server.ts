// Step 1 of a password reset: ask for the email and send a link if there's an account.
import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { users } from '#lib/server/db/schema.ts';
import { sendResetEmail } from '#lib/server/auth/emailLinks.ts';
import { hit, tooMany } from '#lib/server/auth/rateLimit.ts';
import { normalizeEmail } from '#lib/auth/rules.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ request, url, getClientAddress }) => {
		const email = normalizeEmail(String((await request.formData()).get('email') ?? ''));
		const wait = hit(`reset-ip:${getClientAddress()}`, 5, 60) || hit(`reset-email:${email}`, 3, 60);
		if (wait) return fail(429, { error: tooMany(wait) });

		const [user] = await db.select().from(users).where(eq(users.email, email));
		if (user) await sendResetEmail(user, url.origin);
		// Same answer either way, so this form can't be used to find out who has an account.
		return { sent: true };
	}
};
