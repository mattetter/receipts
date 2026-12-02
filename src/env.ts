// Every environment variable the app uses is declared here. SvelteKit checks them
// when the app starts and exposes them, typed, from `$app/env/private` (server only)
// or `$app/env/public` (if marked public).
import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'Postgres connection string, e.g. postgres://user:pass@host:5432/db',
		schema: (value) => {
			if (!value) throw new Error('DATABASE_URL is not set (copy .env.example to .env)');
			return value;
		}
	}
});
