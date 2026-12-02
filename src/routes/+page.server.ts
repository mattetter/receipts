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
		return { db: { ok: false as const, error: (err as Error).message } };
	}
};
