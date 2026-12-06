// Input rules for accounts. Pure functions, no database, so they're easy to test.

/** Emails are compared lowercase and trimmed, so "Matt@X.com " and "matt@x.com" are one account. */
export function normalizeEmail(raw: string): string {
	return raw.trim().toLowerCase();
}

/** Returns a problem to show the person, or null if the value is fine. */
export function emailProblem(email: string): string | null {
	if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
	return null;
}

// Long passwords beat clever rules (NIST SP 800-63B): a length minimum, no forced symbols.
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 200;

export function passwordProblem(password: string, email = ''): string | null {
	if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
	if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
	if (email && password.toLowerCase() === email) return "Don't use your email address as your password.";
	return null;
}

export function displayNameProblem(name: string): string | null {
	if (name.length < 2 || name.length > 40) return 'Use 2 to 40 characters for your public name.';
	return null;
}

/** Only follow redirects to our own pages, never "//evil.com" or "https://evil.com". */
export function safeNext(next: string | null): string {
	return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}
