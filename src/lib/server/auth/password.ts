// Password hashing with argon2id (the library's default). Settings follow OWASP's
// minimum recommendation: 19 MiB of memory, 2 passes, 1 thread.
import { hash, verify } from '@node-rs/argon2';

const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export function hashPassword(password: string): Promise<string> {
	return hash(password, OPTIONS);
}

export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
	try {
		return await verify(storedHash, password);
	} catch {
		return false; // a malformed hash (like the seed account's "!") never matches
	}
}

// Checked when an email has no account, so a wrong email takes as long as a wrong password
// and response time doesn't reveal who has an account.
let dummy: Promise<string> | undefined;
export async function burnTime(password: string): Promise<void> {
	dummy ??= hashPassword('not-a-real-password');
	await verifyPassword(await dummy, password);
}
