// Sign-in sessions. The browser holds a random token in a cookie; the database holds its hash.
// A session lasts 30 days and is pushed back to 30 whenever it's used in its last 15.
import type { Cookies } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { sessions, users } from '../db/schema.ts';
import { hashToken, newToken } from './tokens.ts';

const DAY = 24 * 60 * 60 * 1000;
const LIFETIME = 30 * DAY;
const RENEW_WITHIN = 15 * DAY;
export const SESSION_COOKIE = 'session';

export interface SessionUser {
	id: string;
	email: string;
	displayName: string;
	verified: boolean;
	isAdmin: boolean;
}

export async function createSession(cookies: Cookies, userId: string) {
	const token = newToken();
	const expiresAt = new Date(Date.now() + LIFETIME);
	await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt });
	setCookie(cookies, token, expiresAt);
}

/** Looks up the cookie's session. Returns the user, or null (and clears a dead cookie). */
export async function readSession(cookies: Cookies): Promise<SessionUser | null> {
	const token = cookies.get(SESSION_COOKIE);
	if (!token) return null;
	const id = hashToken(token);
	const [row] = await db
		.select({ expiresAt: sessions.expiresAt, user: users })
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.where(eq(sessions.id, id));

	if (!row || row.expiresAt.getTime() <= Date.now()) {
		if (row) await db.delete(sessions).where(eq(sessions.id, id));
		cookies.delete(SESSION_COOKIE, { path: '/' });
		return null;
	}
	if (row.expiresAt.getTime() - Date.now() < RENEW_WITHIN) {
		const expiresAt = new Date(Date.now() + LIFETIME);
		await db.update(sessions).set({ expiresAt }).where(eq(sessions.id, id));
		setCookie(cookies, token, expiresAt);
	}
	const u = row.user;
	return { id: u.id, email: u.email, displayName: u.displayName, verified: u.emailVerifiedAt !== null, isAdmin: u.isAdmin };
}

export async function endSession(cookies: Cookies) {
	const token = cookies.get(SESSION_COOKIE);
	if (token) await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
	cookies.delete(SESSION_COOKIE, { path: '/' });
}

/** Signs someone out everywhere, e.g. after a password reset. */
export async function endAllSessions(userId: string) {
	await db.delete(sessions).where(eq(sessions.userId, userId));
}

function setCookie(cookies: Cookies, token: string, expires: Date) {
	// httpOnly: page scripts can't read it. sameSite lax: other sites can't send it with a form post.
	// SvelteKit marks it secure (HTTPS only) everywhere except http://localhost.
	cookies.set(SESSION_COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', expires });
}
