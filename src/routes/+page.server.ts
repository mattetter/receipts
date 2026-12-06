// Home page: every question and claim, with its headline band.
// (The designed home page shows a neighborhood of popular hubs; that comes once there are many.)
import { listHubs } from '#lib/server/hubPage.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ hubs: await listHubs() });
