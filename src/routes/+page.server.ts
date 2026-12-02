// Runs only on the server, before the page renders.
// For Phase 0 it just proves the app can talk to Postgres.
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	try {
		const [row] = await db.execute<{ now: string; version: string }>(
			sql`select now()::text as now, version() as version`
		);
		return { db: { ok: true as const, time: row.now, version: row.version } };
	} catch (err) {
		// Drizzle wraps driver errors ("Failed query: ..."); the real reason is in `cause`.
		const e = err as Error & { cause?: Error & { code?: string } };
		const reason = e.cause ? `${e.cause.code ?? ''} ${e.cause.message}`.trim() : e.message;
		console.error('Database check failed:', reason);
		return { db: { ok: false as const, error: reason } };
	}
};
