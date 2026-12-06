// Works out a source's type from its link, so contributors don't choose it themselves
// (anyone could pick "Official record"). A short, public list: edit it in a pull request.
// Phase 2 replaces most of this with automatic checks; until then, unknown sites count as
// "Opinion or other site", the lowest type, until someone reviews them.
import type { Tier } from '../scoring/score.ts';

export interface Recognized {
	url: string; // cleaned up: no #fragment
	host: string;
	tier: Tier;
	publisher: string | null;
	known: boolean; // false = not on the list, so it got the default type
}

// Checked in order; the first match wins. Hosts match exactly or as a subdomain.
const KNOWN: [hosts: string[], tier: Tier, publisher: string | null][] = [
	// Peer-reviewed research. (PubMed is on a .gov site but lists studies, so it comes first.)
	[['pubmed.ncbi.nlm.nih.gov', 'pmc.ncbi.nlm.nih.gov'], 'peer_reviewed', 'PubMed'],
	[['doi.org'], 'peer_reviewed', null],
	[['aeaweb.org'], 'peer_reviewed', 'American Economic Association'],
	[['nature.com'], 'peer_reviewed', 'Nature'],
	[['science.org'], 'peer_reviewed', 'Science'],
	[['pnas.org'], 'peer_reviewed', 'PNAS'],
	[['nejm.org'], 'peer_reviewed', 'New England Journal of Medicine'],
	[['thelancet.com'], 'peer_reviewed', 'The Lancet'],
	[['jamanetwork.com'], 'peer_reviewed', 'JAMA'],
	[['academic.oup.com'], 'peer_reviewed', 'Oxford Academic'],
	[['journals.uchicago.edu'], 'peer_reviewed', 'University of Chicago Press journals'],
	[['onlinelibrary.wiley.com'], 'peer_reviewed', 'Wiley'],
	[['link.springer.com'], 'peer_reviewed', 'Springer'],
	[['sciencedirect.com'], 'peer_reviewed', 'ScienceDirect'],
	[['tandfonline.com'], 'peer_reviewed', 'Taylor & Francis'],

	// Official records and original data.
	[['bls.gov'], 'primary', 'Bureau of Labor Statistics'],
	[['bea.gov'], 'primary', 'Bureau of Economic Analysis'],
	[['census.gov'], 'primary', 'U.S. Census Bureau'],
	[['fiscaldata.treasury.gov', 'treasury.gov'], 'primary', 'U.S. Treasury'],
	[['cbo.gov'], 'primary', 'Congressional Budget Office'],
	[['federalreserve.gov'], 'primary', 'Federal Reserve'],
	[['fred.stlouisfed.org'], 'primary', 'FRED, Federal Reserve Bank of St. Louis'],
	[['congress.gov'], 'primary', 'Congress.gov'],
	[['gao.gov'], 'primary', 'Government Accountability Office'],
	[['eia.gov'], 'primary', 'Energy Information Administration'],
	[['ssa.gov'], 'primary', 'Social Security Administration'],
	[['cdc.gov'], 'primary', 'CDC'],

	// News with editorial standards, fact-checkers, research and reference.
	[['apnews.com'], 'secondary', 'Associated Press'],
	[['reuters.com'], 'secondary', 'Reuters'],
	[['bloomberg.com'], 'secondary', 'Bloomberg'],
	[['nytimes.com'], 'secondary', 'The New York Times'],
	[['wsj.com'], 'secondary', 'The Wall Street Journal'],
	[['washingtonpost.com'], 'secondary', 'The Washington Post'],
	[['usatoday.com'], 'secondary', 'USA Today'],
	[['npr.org'], 'secondary', 'NPR'],
	[['pbs.org'], 'secondary', 'PBS'],
	[['bbc.com', 'bbc.co.uk'], 'secondary', 'BBC'],
	[['economist.com'], 'secondary', 'The Economist'],
	[['ft.com'], 'secondary', 'Financial Times'],
	[['foxnews.com', 'foxbusiness.com'], 'secondary', 'Fox News'],
	[['cnn.com'], 'secondary', 'CNN'],
	[['nbcnews.com'], 'secondary', 'NBC News'],
	[['cbsnews.com'], 'secondary', 'CBS News'],
	[['abcnews.go.com'], 'secondary', 'ABC News'],
	[['politico.com'], 'secondary', 'Politico'],
	[['axios.com'], 'secondary', 'Axios'],
	[['thehill.com'], 'secondary', 'The Hill'],
	[['factcheck.org'], 'secondary', 'FactCheck.org'],
	[['politifact.com'], 'secondary', 'PolitiFact'],
	[['pewresearch.org'], 'secondary', 'Pew Research Center'],
	[['crfb.org'], 'secondary', 'Committee for a Responsible Federal Budget'],
	[['nber.org'], 'secondary', 'NBER (working papers, not yet peer-reviewed)'],
	[['wikipedia.org'], 'secondary', 'Wikipedia']
];

// Paths that mark opinion pieces, even on news sites.
const OPINION_PATH = /\/(opinion|opinions|commentary|editorials?|op-ed|blogs?)\//i;

function matches(host: string, h: string) {
	return host === h || host.endsWith('.' + h);
}

/** Returns null if the text isn't a usable web link. */
export function recognize(raw: string): Recognized | null {
	let u: URL;
	try {
		u = new URL(raw.trim());
	} catch {
		return null;
	}
	if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
	u.hash = '';
	const host = u.hostname.replace(/^www\./, '');
	const url = u.toString();

	for (const [hosts, tier, publisher] of KNOWN) {
		if (hosts.some((h) => matches(host, h))) {
			const opinion = tier === 'secondary' && OPINION_PATH.test(u.pathname);
			return { url, host, tier: opinion ? 'commentary' : tier, publisher, known: true };
		}
	}
	// Any other U.S. government site counts as an official record.
	if (host.endsWith('.gov') || host.endsWith('.mil')) return { url, host, tier: 'primary', publisher: host, known: true };
	return { url, host, tier: 'commentary', publisher: host, known: false };
}

/** How each source type reads to people. */
export const SOURCE_LABEL: Record<Tier, string> = {
	primary: 'Official record',
	peer_reviewed: 'Peer-reviewed study',
	secondary: 'News or analysis',
	commentary: 'Opinion or other site'
};
