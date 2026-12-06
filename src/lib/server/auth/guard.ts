// Page guards. Use requireUser for pages that need a sign-in, and requireConfirmed for
// anything that adds or changes evidence (unconfirmed accounts can read but not write).
import { error, redirect } from '@sveltejs/kit';
import type { SessionUser } from './session.ts';

export function requireUser(locals: App.Locals, url: URL): SessionUser {
	if (!locals.user) redirect(303, `/signin?next=${encodeURIComponent(url.pathname + url.search)}`);
	return locals.user;
}

export function requireConfirmed(locals: App.Locals, url: URL): SessionUser {
	const user = requireUser(locals, url);
	if (!user.verified) error(403, 'Confirm your email address before adding evidence. Check your inbox, or resend the link from your account page.');
	return user;
}
