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
	},
	RESEND_API_KEY: {
		description: 'API key for sending email through Resend. Leave unset in development: emails print to the terminal instead.',
		schema: (value) => value || undefined
	},
	EMAIL_FROM: {
		description: 'Sender for site email, e.g. "Receipts <noreply@receipts.mattetter.com>". Must be a domain verified in Resend.',
		schema: (value) => value || 'Receipts <noreply@receipts.mattetter.com>'
	}
});
