// The two kinds of email link: confirm your address (good for 24 hours) and reset your password
// (good for 1 hour). Each link works once, and sending a new one cancels the old one.
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { emailTokens } from '../db/schema.ts';
import { sendMail } from '../mail.ts';
import { hashToken, newToken } from './tokens.ts';

type Purpose = 'verify_email' | 'reset_password';
const HOURS: Record<Purpose, number> = { verify_email: 24, reset_password: 1 };

async function issue(userId: string, email: string, purpose: Purpose): Promise<string> {
	const token = newToken();
	await db.transaction(async (tx) => {
		await tx.delete(emailTokens).where(and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, purpose)));
		await tx.insert(emailTokens).values({
			id: hashToken(token),
			userId,
			purpose,
			email,
			expiresAt: new Date(Date.now() + HOURS[purpose] * 3600_000)
		});
	});
	return token;
}

export async function sendConfirmEmail(user: { id: string; email: string; displayName: string }, origin: string) {
	const token = await issue(user.id, user.email, 'verify_email');
	await sendMail({
		to: user.email,
		subject: 'Confirm your email for Receipts',
		text: `Hi ${user.displayName},\n\nConfirm your email to start adding evidence on Receipts:\n\n${origin}/verify?token=${token}\n\nThe link works for 24 hours. If you didn't sign up, ignore this email.`
	});
}

export async function sendResetEmail(user: { id: string; email: string }, origin: string) {
	const token = await issue(user.id, user.email, 'reset_password');
	await sendMail({
		to: user.email,
		subject: 'Reset your Receipts password',
		text: `Someone asked to reset the password for this email on Receipts.\n\nTo choose a new password:\n\n${origin}/reset/${token}\n\nThe link works for 1 hour. If this wasn't you, ignore this email; your password hasn't changed.`
	});
}

/** Finds a live link without using it up (for showing the reset form). */
export async function peekLink(token: string, purpose: Purpose) {
	const [row] = await db
		.select()
		.from(emailTokens)
		.where(and(eq(emailTokens.id, hashToken(token)), eq(emailTokens.purpose, purpose), gt(emailTokens.expiresAt, new Date())));
	return row ?? null;
}

/** Uses a link up: returns its row once, then it's gone. */
export async function useLink(token: string, purpose: Purpose) {
	const row = await peekLink(token, purpose);
	if (!row) return null;
	const deleted = await db.delete(emailTokens).where(eq(emailTokens.id, row.id)).returning({ id: emailTokens.id });
	return deleted.length ? row : null; // if two clicks race, only one wins
}
