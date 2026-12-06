// Makes the signed-in person (or null) available to every page, e.g. for the header.
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	user: locals.user ? { displayName: locals.user.displayName, verified: locals.user.verified } : null
});
