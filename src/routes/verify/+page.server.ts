// The confirm-your-email link lands here.
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { users } from '#lib/server/db/schema.ts';
import { useLink } from '#lib/server/auth/emailLinks.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const link = await useLink(url.searchParams.get('token') ?? '', 'verify_email');
	if (!link) return { ok: false };
	// Only confirms the address the link was sent to, in case the account's email changed since.
	await db
		.update(users)
		.set({ emailVerifiedAt: new Date() })
		.where(and(eq(users.id, link.userId), eq(users.email, link.email), isNull(users.emailVerifiedAt)));
	return { ok: true };
};
