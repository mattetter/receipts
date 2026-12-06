// Loads one question or claim by its URL slug.
import { error, redirect } from '@sveltejs/kit';
import { getHubPage } from '#lib/server/hubPage.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const page = await getHubPage(params.slug);
	if (!page) error(404, 'No question or claim at this address.');
	// A hub merged into another one sends readers to where it lives now.
	if ('redirectTo' in page) {
		if (!page.redirectTo) error(404, 'This question was merged, but its new home is missing.');
		redirect(301, `/q/${page.redirectTo}`);
	}
	return page;
};
