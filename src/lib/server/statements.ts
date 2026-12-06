// Adding a statement to a hub: the source (reused if the link is already known), the statement,
// the citation with its exact quote, and the placement on the hub, all in one transaction.
import { eq } from 'drizzle-orm';
import { db } from './db/index.ts';
import * as t from './db/schema.ts';
import { recognize } from '../sources/recognize.ts';
import { recomputeScores } from './scoring.ts';
import type { Side } from '../scoring/score.ts';

export const RELEVANCE = { directly: 1, partly: 0.6, background: 0.3 } as const;
export type RelevanceChoice = keyof typeof RELEVANCE;

export interface NewStatement {
	hubId: string;
	side: Side;
	url: string;
	sourceTitle: string;
	datasetId: string | null;
	quote: string;
	text: string;
	measure: { series: string; start: string | null; end: string | null } | null;
	relevance: RelevanceChoice;
	topicId: number | null;
	newTopic: string;
	userId: string;
}

/** Checks a submission. Returns problems keyed by field, empty if it's fine. */
export function problemsWith(s: Omit<NewStatement, 'userId' | 'hubId'>): Record<string, string> {
	const p: Record<string, string> = {};
	if (!recognize(s.url)) p.url = 'Paste a full web link, starting with https://';
	if (s.text.length < 10) p.text = 'Write the statement as one full sentence.';
	if (s.text.length > 280) p.text = 'Keep it to 280 characters. Split long statements into two.';
	if (/\d/.test(s.text) && !s.quote) p.quote = 'Your statement has a number, so copy the words or figure from the source exactly.';
	if (s.quote.length > 1000) p.quote = 'Keep the quote under 1,000 characters: just the part that shows the figure.';
	if (s.measure?.start && s.measure?.end && s.measure.start > s.measure.end) p.measure = '"From" should come before "To".';
	if (s.newTopic.length > 40) p.topic = 'Keep topic names short.';
	return p;
}

/** Saves it and returns the new statement's id. Scores are recomputed before returning. */
export async function addStatement(s: NewStatement): Promise<string> {
	const src = recognize(s.url)!;
	const by = { createdBy: s.userId, updatedBy: s.userId };

	const statementId = await db.transaction(async (tx) => {
		// Reuse a source we already know, keeping its type; otherwise record it with the
		// type recognized from the link ("auto", so a person can correct it later).
		let [source] = await tx.select({ id: t.sources.id }).from(t.sources).where(eq(t.sources.url, src.url));
		if (!source) {
			[source] = await tx
				.insert(t.sources)
				.values({ url: src.url, title: s.sourceTitle || null, publisher: src.publisher, tier: src.tier, tierSetBy: 'auto', ...by })
				.returning({ id: t.sources.id });
		}

		const [statement] = await tx
			.insert(t.statements)
			.values({
				text: s.text,
				measureSeries: s.measure?.series || null,
				measureStart: s.measure?.start ?? null,
				measureEnd: s.measure?.end ?? null,
				...by
			})
			.returning({ id: t.statements.id });

		// Fit stays empty: the contributor isn't the one who checks that the source says it.
		await tx.insert(t.statementSources).values({
			statementId: statement.id,
			sourceId: source.id,
			datasetId: s.datasetId,
			quote: s.quote || null,
			...by
		});

		let topicId = s.topicId;
		if (s.newTopic) {
			const [topic] = await tx
				.insert(t.topics)
				.values({ name: s.newTopic })
				.onConflictDoUpdate({ target: t.topics.name, set: { name: s.newTopic } })
				.returning({ id: t.topics.id });
			topicId = topic.id;
		}

		await tx.insert(t.hubStatements).values({
			hubId: s.hubId,
			statementId: statement.id,
			topicId,
			relation: s.side,
			relevance: RELEVANCE[s.relevance].toFixed(2),
			...by
		});
		return statement.id;
	});

	await recomputeScores(db);
	return statementId;
}
