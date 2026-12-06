// Database connection, shared by the whole server.
// Lives under lib/server so SvelteKit refuses to ever ship it to the browser.
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { DATABASE_URL } from '$app/env/private';
import * as schema from './schema.ts';

// One connection pool for the app. `postgres` handles pooling for us.
const client = postgres(DATABASE_URL);

// casing must match drizzle.config.ts so column names line up.
export const db = drizzle(client, { schema, casing: 'snake_case' });
