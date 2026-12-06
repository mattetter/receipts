// Simple in-memory rate limits: at most `max` attempts per key in each window.
// Kept in memory because Phase 1 runs as one process; limits reset if the app restarts.
// Move this to Postgres or Redis if the app ever runs on more than one process.
const windows = new Map<string, { count: number; resetAt: number }>();

/** Counts one attempt. Returns how many seconds to wait if over the limit, else 0. */
export function hit(key: string, max: number, windowMinutes: number): number {
	const now = Date.now();
	if (windows.size > 10_000) {
		for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
	}
	const w = windows.get(key);
	if (!w || w.resetAt <= now) {
		windows.set(key, { count: 1, resetAt: now + windowMinutes * 60_000 });
		return 0;
	}
	w.count++;
	return w.count > max ? Math.ceil((w.resetAt - now) / 1000) : 0;
}

export function tooMany(seconds: number): string {
	const minutes = Math.ceil(seconds / 60);
	return `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}

/** For tests. */
export function resetLimits() {
	windows.clear();
}
