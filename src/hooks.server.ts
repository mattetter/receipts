// Runs before every request: works out who's signed in from the session cookie.
import type { Handle } from '@sveltejs/kit/hooks';
import { readSession } from '#lib/server/auth/session.ts';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = await readSession(event.cookies);
	return resolve(event);
};
