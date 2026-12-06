// One statement: its sources and checks. Signed-in, confirmed people can check a source
// (not one they added) or add another source.
import { error, fail } from '@sveltejs/kit';
import { getStatementPage } from '#lib/server/statementPage.ts';
import { addCitation, checkCitation, citationProblems, NotAllowed, VERDICT_FIT, type Verdict } from '#lib/server/citations.ts';
import { requireUser } from '#lib/server/auth/guard.ts';
import { hit, tooMany } from '#lib/server/auth/rateLimit.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const page = await getStatementPage(params.id, locals.user?.id ?? null);
	if (!page) error(404, 'No statement at this address.');
	return { ...page, viewer: locals.user ? { confirmed: locals.user.verified } : null };
};

export const actions: Actions = {
	check: async ({ request, params, locals, url }) => {
		const user = requireUser(locals, url);
		if (!user.verified) return fail(403, { action: 'check', error: 'Confirm your email before checking sources.' });
		const f = await request.formData();
		const citationId = String(f.get('citationId') ?? '');
		const verdict = String(f.get('verdict') ?? '') as Verdict;
		const note = String(f.get('note') ?? '').trim().slice(0, 500);
		if (!(verdict in VERDICT_FIT)) return fail(400, { action: 'check', citationId, error: 'Pick what you found.' });
		if ((verdict === 'does_not_support' || verdict === 'quote_missing') && !note)
			return fail(400, { action: 'check', citationId, error: 'Say briefly what you found, so others can see why.' });
		const wait = hit(`check:${user.id}`, 60, 60);
		if (wait) return fail(429, { action: 'check', citationId, error: tooMany(wait) });

		// The page belongs to this statement; make sure the citation does too.
		const page = await getStatementPage(params.id, user.id);
		if (!page?.citations.some((c) => c.id === citationId)) return fail(400, { action: 'check', citationId, error: 'That source is not on this statement.' });
		try {
			await checkCitation(citationId, user.id, verdict, note);
		} catch (e) {
			if (e instanceof NotAllowed) return fail(403, { action: 'check', citationId, error: e.message });
			throw e;
		}
		return { action: 'check', citationId, done: 'Thanks. Your check is recorded and the score is updated.' };
	},

	addSource: async ({ request, params, locals, url }) => {
		const user = requireUser(locals, url);
		if (!user.verified) return fail(403, { action: 'addSource', error: 'Confirm your email before adding sources.' });
		const page = await getStatementPage(params.id, user.id);
		if (!page) error(404, 'No statement at this address.');

		const f = await request.formData();
		const get = (k: string) => String(f.get(k) ?? '').trim();
		const values = { url: get('url'), sourceTitle: get('sourceTitle').slice(0, 300), datasetId: get('datasetId'), quote: get('quote') };
		const c = { ...values, datasetId: page.datasets.some((d) => d.id === values.datasetId) ? values.datasetId : null };
		const problems = citationProblems(c, page.statement.hasNumber);
		if (Object.keys(problems).length) return fail(400, { action: 'addSource', problems, values });
		const wait = hit(`add-source:${user.id}`, 30, 60);
		if (wait) return fail(429, { action: 'addSource', error: tooMany(wait), values });

		try {
			await addCitation({ ...c, statementId: page.statement.id, userId: user.id });
		} catch (e) {
			if (e instanceof NotAllowed) return fail(400, { action: 'addSource', error: e.message, values });
			throw e;
		}
		return { action: 'addSource', done: 'Source added. Someone else can now check it.' };
	}
};
