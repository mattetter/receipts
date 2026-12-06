// Turns a reason code into the one plain sentence readers see under a band.
// Fixed templates, no AI: the same score always gets the same sentence.
import type { Reason, Tier } from './score.ts';

// How source types read in a sentence. Readers never see tier names or numbers.
const ONE: Record<Tier, string> = {
	primary: 'an official record',
	peer_reviewed: 'a peer-reviewed study',
	secondary: 'a news report or analysis',
	commentary: 'an opinion piece or unreviewed site'
};
const MANY: Record<Tier, string> = {
	primary: 'official records',
	peer_reviewed: 'peer-reviewed studies',
	secondary: 'news and analysis',
	commentary: 'opinion and unreviewed sites'
};

export function reasonSentence(reason: Reason): string {
	const tier = reason.params?.tier;
	const one = tier ? ONE[tier] : 'a source';
	switch (reason.code) {
		case 'empty':
			return 'No statements yet.';
		case 'retracted':
			return 'This statement was retracted.';
		case 'superseded':
			return 'Based on figures that newer data has replaced.';
		case 'disputed':
			return 'Credible sources disagree on this.';
		case 'tier_cap':
			return `So far only ${tier ? MANY[tier] : 'news and analysis'}, no original data or studies.`;
		case 'weaker_half':
			return `Held back by its weaker half, which cites ${one}.`;
		case 'unchecked':
			return `The strongest evidence is ${one}, but nobody has checked yet that it says this.`;
		case 'provisional':
			return 'Based on early figures that may be revised.';
		case 'unsupported':
			return "Checkers found its sources don't support it.";
		case 'indirect':
			return 'The best evidence only partly bears on this.';
		case 'strong': {
			const others = (reason.params?.n ?? 1) - 1;
			const plus = others > 0 ? `, plus ${others} other independent source${others > 1 ? 's' : ''}` : '';
			return `Backed by ${one}${plus}.`;
		}
	}
}
