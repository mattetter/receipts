import { defineConfig } from 'drizzle-kit';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

export default defineConfig({
	schema: './src/lib/server/db/schema.ts',
	out: './drizzle', // generated SQL migrations, committed to git
	dialect: 'postgresql',
	casing: 'snake_case', // camelCase in TypeScript, snake_case in Postgres
	dbCredentials: { url: process.env.DATABASE_URL },
	strict: true,
	verbose: true
});
