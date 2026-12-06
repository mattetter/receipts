// Improving an existing statement: checking one of its citations, or adding another source.
import { and, eq, isNull } from 'drizzle-orm';
import { db } from './db/index.ts';
import * as t from './db/schema.ts';
import { recognize } from '../sources/recognize.ts';
import { recomputeScores } from './scoring.ts';

export type Verdict = (typeof t.checkVerdict.enumValues)[number];

// What each answer means for the citation's fit (how well the source supports the statement).
export const VERDICT_FIT: Record<Verdict, number> = { supports: 1, partly: 0.6, does_not_support: 0, quote_missing: 0 };
export const VERDICT_LABEL: Record<Verdict, string> = {
	supports: 'Supports it',
	partly: 'Partly supports it',
	does_not_support: "Doesn't support it",
	quote_missing: "Quote isn't on the page"
};

export class NotAllowed extends Error {}

/**
 * Records one person's check of a citation, then sets the citation's fit to the average of all
 * checks. The fit change goes through the normal history trigger, so it's logged with who and why.
 */
export async function checkCitation(citationId: string, userId: string, verdict: Verdict, note: string) {
	await db.transaction(async (tx) => {
		const [citation] = await tx
			.select({ id: t.statementSources.id, createdBy: t.statementSources.createdBy })
			.from(t.statementSources)
			.where(and(eq(t.statementSources.id, citationId), isNull(t.statementSources.removedAt)));
		if (!citation) throw new NotAllowed('That source is no longer on this statement.');
		if (citation.createdBy === userId) throw new NotAllowed("You added this source, so someone else needs to check it.");

		await tx
			.insert(t.citationChecks)
			.values({ statementSourceId: citationId, userId, verdict, note: note || null })
			.onConflictDoUpdate({
				target: [t.citationChecks.statementSourceId, t.citationChecks.userId],
				set: { verdict, note: note || null, updatedAt: new Date() }
			});

		const checks = await tx
			.select({ verdict: t.citationChecks.verdict })
			.from(t.citationChecks)
			.where(eq(t.citationChecks.statementSourceId, citationId));
		const fit = checks.reduce((sum, c) => sum + VERDICT_FIT[c.verdict], 0) / checks.length;
		await tx
			.update(t.statementSources)
			.set({ fit: fit.toFixed(2), updatedBy: userId, editReason: `Checked: ${VERDICT_LABEL[verdict].toLowerCase()}` })
			.where(eq(t.statementSources.id, citationId));
	});
	await recomputeScores(db);
}

export interface NewCitation {
	statementId: string;
	url: string;
	sourceTitle: string;
	datasetId: string | null;
	quote: string;
	userId: string;
}

export function citationProblems(c: Omit<NewCitation, 'userId' | 'statementId'>, statementHasNumber: boolean): Record<string, string> {
	const p: Record<string, string> = {};
	if (!recognize(c.url)) p.url = 'Paste a full web link, starting with https://';
	if (statementHasNumber && !c.quote) p.quote = 'This statement has a number, so copy the words or figure from the source exactly.';
	if (c.quote.length > 1000) p.quote = 'Keep the quote under 1,000 characters.';
	return p;
}

/** Adds another source to a statement. Refuses a source the statement already cites. */
export async function addCitation(c: NewCitation) {
	const src = recognize(c.url)!;
	const by = { createdBy: c.userId, updatedBy: c.userId };
	await db.transaction(async (tx) => {
		let [source] = await tx.select({ id: t.sources.id }).from(t.sources).where(eq(t.sources.url, src.url));
		if (!source) {
			[source] = await tx
				.insert(t.sources)
				.values({ url: src.url, title: c.sourceTitle || null, publisher: src.publisher, tier: src.tier, tierSetBy: 'auto', ...by })
				.returning({ id: t.sources.id });
		}
		const added = await tx
			.insert(t.statementSources)
			.values({ statementId: c.statementId, sourceId: source.id, datasetId: c.datasetId, quote: c.quote || null, ...by })
			.onConflictDoNothing()
			.returning({ id: t.statementSources.id });
		if (!added.length) throw new NotAllowed('This statement already cites that source.');
	});
	await recomputeScores(db);
}
