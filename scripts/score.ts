// Recompute every score in the database:  npm run db:score
// (db:seed runs this too.) Safe to run any time: scores are always rebuilt from the evidence.
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as t from '../src/lib/server/db/schema';
import { recomputeScores } from '../src/lib/server/scoring';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set (run with: npm run db:score)');
const client = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
const db = drizzle(client, { schema: t, casing: 'snake_case' });

console.log('Scored:', await recomputeScores(db));
await client.end();
