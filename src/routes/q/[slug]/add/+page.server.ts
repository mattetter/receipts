// Add a statement to a question or claim. Signed-in, confirmed accounts only.
import { error, fail, redirect } from '@sveltejs/kit';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import * as t from '#lib/server/db/schema.ts';
import { requireUser } from '#lib/server/auth/guard.ts';
import { hit, tooMany } from '#lib/server/auth/rateLimit.ts';
import { loadRules } from '#lib/server/scoring.ts';
import { addStatement, problemsWith, RELEVANCE, type RelevanceChoice } from '#lib/server/statements.ts';
import type { Side } from '#lib/scoring/score.ts';
import type { Actions, PageServerLoad } from './$types';

const SIDES = { question: ['answer', 'context'], claim: ['supports', 'challenges', 'context'] } as const;

async function hubFor(slug: string) {
	const [hub] = await db.select().from(t.hubs).where(and(eq(t.hubs.slug, slug), eq(t.hubs.state, 'active')));
	if (!hub) error(404, 'No question or claim at this address.');
	return hub;
}

export const load: PageServerLoad = async ({ params, url, locals }) => {
	const user = requireUser(locals, url);
	const hub = await hubFor(params.slug);
	const sides: readonly Side[] = SIDES[hub.kind];
	const asked = url.searchParams.get('side') as Side;

	// Topics already used on this hub come first in the list.
	const used = await db
		.selectDistinct({ id: t.hubStatements.topicId })
		.from(t.hubStatements)
		.where(and(eq(t.hubStatements.hubId, hub.id), isNotNull(t.hubStatements.topicId)));
	const usedIds = used.map((u) => u.id!).filter(Boolean);
	const allTopics = await db.select().from(t.topics).orderBy(t.topics.name);
	const hubTopics = usedIds.length ? allTopics.filter((tp) => usedIds.includes(tp.id)) : [];

	return {
		confirmed: user.verified,
		hub: { slug: hub.slug, text: hub.text, kind: hub.kind },
		sides,
		side: sides.includes(asked) ? asked : sides[0],
		topics: [...hubTopics, ...allTopics.filter((tp) => !usedIds.includes(tp.id))],
		datasets: await db.select({ id: t.datasets.id, name: t.datasets.name }).from(t.datasets).orderBy(t.datasets.name),
		rules: await loadRules(db)
	};
};

export const actions: Actions = {
	default: async ({ request, params, url, locals }) => {
		const user = requireUser(locals, url);
		if (!user.verified) return fail(403, { problems: { form: 'Confirm your email before adding evidence.' } as Record<string, string>, values: {} as Record<string, string> });
		const hub = await hubFor(params.slug);

		const f = await request.formData();
		const get = (k: string) => String(f.get(k) ?? '').trim();
		const month = (k: string) => (/^\d{4}-\d{2}$/.test(get(k)) ? `${get(k)}-01` : null);
		const values = {
			side: get('side'),
			url: get('url'),
			sourceTitle: get('sourceTitle'),
			datasetId: get('datasetId'),
			quote: get('quote'),
			text: get('text').replace(/\s+/g, ' '),
			measureSeries: get('measureSeries'),
			measureStart: get('measureStart'),
			measureEnd: get('measureEnd'),
			relevance: get('relevance'),
			topicId: get('topicId'),
			newTopic: get('newTopic')
		};

		const sides: readonly string[] = SIDES[hub.kind];
		const submission = {
			side: (sides.includes(values.side) ? values.side : sides[0]) as Side,
			url: values.url,
			sourceTitle: values.sourceTitle.slice(0, 300),
			datasetId: values.datasetId || null,
			quote: values.quote,
			text: values.text,
			measure:
				values.measureSeries || month('measureStart') || month('measureEnd')
					? { series: values.measureSeries, start: month('measureStart'), end: month('measureEnd') }
					: null,
			relevance: (values.relevance in RELEVANCE ? values.relevance : 'directly') as RelevanceChoice,
			topicId: values.topicId ? Number(values.topicId) : null,
			newTopic: values.newTopic
		};

		const problems = problemsWith(submission);
		if (submission.datasetId) {
			const found = await db.select({ id: t.datasets.id }).from(t.datasets).where(inArray(t.datasets.id, [submission.datasetId]));
			if (!found.length) problems.datasetId = 'Pick a data series from the list.';
		}
		if (Object.keys(problems).length) return fail(400, { problems: problems as Record<string, string>, values: values as Record<string, string> });

		const wait = hit(`add-statement:${user.id}`, 30, 60);
		if (wait) return fail(429, { problems: { form: tooMany(wait) } as Record<string, string>, values: values as Record<string, string> });

		const id = await addStatement({ ...submission, hubId: hub.id, userId: user.id });
		redirect(303, `/q/${hub.slug}#s-${id}`);
	}
};
