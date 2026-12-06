# Receipts: Design Plan

Dec 2, 2026 · Matt Etter

Living version: https://claude.ai/artifact/H3RwsK4MmGJbFqXL4717zP

## Purpose and goals

An open site where anyone can pose a political question or claim and attach sourced statements, so disagreements get settled by evidence instead of by whoever argues longest.

- **Primary goal:** something to point to when a claim is unsubstantiated or an argument goes in circles. "Don't argue with me, argue with the data. If you have solid evidence, add it."
- **Stretch goal:** if it becomes popular, be ready to earn modest revenue without compromising neutrality.
- **First test user:** my brother. He knows I built it, so if he engages with it rather than dismissing it as my site, the trust design is working.

**Non-goals**

- Issuing verdicts on what is true. The site collects and scores evidence; readers decide.
- A live debate or chat tool. Lookup comes first; related questions are a secondary feature.
- A curated site. If I control what gets in, it is my opinion with footnotes.

## Core principles

Trust comes from mechanisms anyone can inspect, never from the owner's judgment.

1. **No verdicts.** The site never says a claim is true or false. It shows sourced statements and how well each side is evidenced. Quality always beats quantity: no pile of weak sources outweighs one strong one.
2. **Open contribution.** Anyone can create a hub or add a statement. Everything publishes immediately, labeled "new, unreviewed."
3. **The owner is not a gatekeeper.** My account is an ordinary account. Admin powers cover spam and legal problems only, and every admin action goes in a public log with a reason.
4. **Everything is inspectable.** Open source code (AGPL), a published scoring formula, a public changelog, and a public data dump.
5. **History is never rewritten.** Statements and scores are versioned; changes add new versions with a reason.
6. **Neutral wording.** Hubs are phrased as questions where possible, following a written style guide.
7. **Simple on the surface, exact underneath.** Readers see bands, source types in plain words, and one generated sentence per band saying what holds it back. Scores, weights and formulas stay behind a "How Receipts works" page that links to the exact formula. A model people can't follow reads as bias.

## Content model

Hubs are questions or claims; statements are short sourced assertions attached to hubs; sources are where statements come from.

**Terminology.** Evidence items are called *statements*, not facts: calling something a fact presumes it is true before the evidence is weighed, which the no-verdicts principle rules out. The contested thing on a hub is a *claim*.

| Thing | What it is | Key fields |
| --- | --- | --- |
| Hub | A question ("How did inflation compare under Trump and Biden?") or a claim ("Trump was better for the economy") | text, type (question or claim), neutral summary |
| Statement | One sourced statement, short enough to read at a glance | text, primary source, citing source (optional), measured how, status, as-of date |
| Source | A document a statement comes from | URL, archive URL, publisher, tier, DOI if any |
| Hub-statement placement | Attaches a statement to a hub | topical category, relation, relevance |
| Evidence link | Statement A is supported by statement B | no cycles allowed |
| Related-question link | Hub A often leads to hub B | can loop freely |
| Argument trail | A user's saved, shareable path through hubs | ordered list of hubs |

**Measured how.** Every numeric statement records its data series, start date, and end date. Most apparent conflicts in the prototype (21.5% vs 20.1% inflation, 2.1M vs 3.3M jobs lost) were different endpoints, not lies. Shown side by side with their dates, they explain themselves.

**Primary vs citing source.** A statement is scored on the original data (BLS, BEA, CRFB), not on the article that pointed to it. A correct number found on a partisan site becomes a task: "link the primary source."

**Categories.** Two kinds on every placement:

- **Topical:** Inflation, Jobs, Debt, Wages. Neutral by nature.
- **Relational:** for claim hubs, Supports / Challenges / Context. Placement is rated by users, since deciding a statement "challenges" a claim is a judgment.

**Versioning and status.** Edits close the current version and add a new one. Each statement has a status: current, provisional (expected revision), disputed, superseded (no penalty), or retracted. Status changes record `known_since`, the date the world learned it, so contributors are judged on what was knowable when they rated.

## Scoring

A statement's credibility is source quality times fit, adjusted for status; hubs show coverage (questions) or evidence strength per side (statements), never a truth score.

**Statement credibility**

```
credibility = max(quality × fit, inherited) × status weight
```

- **Source quality** comes from a tier ladder, assigned automatically where possible (domain list, DOI lookup). Within the peer-reviewed tier, citation count (via OpenAlex) nudges quality up a little, normalized by field and paper age; a retraction overrides everything. Four structural tiers, defined by what a source is rather than who publishes it (table below).
- **Fit** (0 to 1): does the source actually say this? Rated by users, flagged first by the AI check. A great source that is misquoted scores near zero.
- **Inherited:** a statement supported by another statement can be as strong as its strongest supporter, but never stronger than its own fit (weakest link).
- **Status weight:** current 1.0, provisional 0.8, disputed 0.5, superseded 0.3, retracted 0.

**Source tiers**

| Tier | Weight | What belongs here | How it's detected |
| --- | --- | --- | --- |
| Official records and original data | 0.90 | Government statistics (BLS, BEA, CBO, Census), legislation, court rulings, official transcripts, and independent original datasets (e.g. private payroll or price indexes) | Domain list: data agencies, courts, central banks, IMF, UN, WHO; known dataset publishers |
| Peer-reviewed | 0.90 | Published academic papers; nudged by field-normalized OpenAlex citations; retracted = 0 | DOI + Crossref lookup |
| Secondary analysis and reporting | 0.60 | News outlets, think tanks, fact-checkers, advocacy orgs, encyclopedias | Default for established publications; triggers a "link the primary source" prompt |
| Commentary and social | 0.20 | Blogs, Substack, op-eds, social posts, forums | Default for unrecognized domains and social platforms |

Grouping think tanks, news, fact-checkers, and advocacy into one Secondary tier avoids the biggest bias trap: never having to defend why one think tank outranks another. When a secondary source cites a real BLS or CBO number, the contributor is nudged to attach the primary source directly.

- **Not everything on a .gov domain is primary data.** White House and agency press releases, member-of-Congress pages, and campaign-style pages are political communications and go to Secondary. Court rulings are primary; parties' briefs are arguments and go to Secondary. The domain list needs path-level exceptions.
- **Records and studies weigh the same.** Records measure what happened; studies explain why. Ranking one above the other is a judgment critics could fairly attack. Distrust of an official figure is settled on the page: independent data that contradicts it marks it disputed, and agreement raises it.
- **What the bands imply:** one checked official record or peer-reviewed study (0.90) scores Strong on its own, and Moderate until checked; secondary sources alone can never reach Moderate, however many there are. That is intended: reporting points to evidence but is not the evidence.

**Hub display**

- **Question hubs: coverage.** Is each part of the question answered? ("Trump I: answered. Biden: answered. Trump II: provisional.")
- **Claim hubs: strength per side.** Supports, Challenges, Context each get a strength. An empty side stays visible as "no evidence yet."
- **Independence:** statements that trace to the same upstream data count once (ten articles quoting one BLS report are one piece of evidence).
- **Quality ceiling:** a side's strength can never exceed its single strongest statement. Strength = strongest weight × (1 minus the product of (1 minus weight) over independent statements). Twenty flat-earth sites at 0.2 each score 0.20; one peer-reviewed paper at 0.9 scores 0.81, and a second independent paper raises that to 0.89. Corroboration helps, but only up to the quality of the best evidence, so spamming weak sources is pointless.
- **Bands, not numbers:** Strong, Moderate, Weak, None. Exact decimals invite arguments about the formula; the formula itself is published on a "How scoring works" page.

## Trust and moderation

Automated checks replace a human gatekeeper on day one; user ratings and reputation take over as the user base grows.

**Automated first pass** (flags with reasons, never blocks or deletes)

- Link works, and the page is archived to the Wayback Machine.
- The quoted number or text actually appears on the page.
- AI fit check: "Does this source support this exact statement?" Shows its reasoning as a visible flag.
- Source tier assigned by domain list or DOI lookup.
- Duplicate detection: suggests merging near-identical hubs or statements.

**Before automated checks exist (phase 1).** New statements display their credibility band immediately, still labeled "new, unreviewed," and the site relies on good-faith early testers until the phase 2 AI fit check lands. Until a statement is rated or checked, its fit defaults to 0.8, so a misquoted primary source can't show Strong on day one.

**Two contributor scores**

| Score | Measures | Checked against | Effect |
| --- | --- | --- | --- |
| Integrity | Deliberate misrepresentation: fake or dead sources, quotes not on the page | The source itself (checkable) | Global; failures hit hard |
| Accuracy | Judgment calls: fit, placement, cherry-picking | Bridged consensus, per topic | Per topic; small nudges, since consensus can be wrong |

**Reputation display.** Five or so broad tiers, not exact numbers, updated in batches (weekly at first, daily once activity is high) so nobody can tie one action to one change. Low-integrity users are weighted down visibly, not shadow banned.

**Hidden test items.** Occasionally show contributors items whose answer is already settled. Integrity tests have a checkable answer ("does this page say X?"); accuracy tests are settled judgment calls. Which items are tests is never revealed.

**Bridging.** A rating counts most when people who usually disagree reach the same answer. Use the open-source Community Notes algorithm rather than inventing one. This needs many raters per item, so it waits for users.

**Contributor incentive.** Extra reputation for adding strong evidence against the side you usually support.

**Cost of accounts.** Without some cost to making accounts, one person with 50 accounts beats bridging. Plan: email verification and rate limits at launch; new accounts' ratings count for little until they build a track record; phone verification as an option if abuse appears.

**Admin powers.** Limited to spam, doxxing, and defamation takedowns. Every action is logged publicly with a reason.

**Hub wording, forks, and merges.** A hub's wording is what every placement depends on, so edits that keep the meaning are edits, and edits that change it create a new hub.

1. **Small edits apply immediately** (typos, clarity), with full history and one-click revert. An AI check asks: "Would any evidence support or challenge the new version differently?" If not, it goes through.
2. **Meaning changes fork.** The editor is offered "create this as a new hub," automatically linked as a related question. The original hub is untouched.
3. **Claim hubs keep the claim as made.** Only typo fixes. If a claim is worded in a loaded way, anyone can add a neutral question hub alongside it instead of rewording the claim.
4. **Old wordings become search aliases and old URLs redirect,** so shared links never break.
5. **Merges are the reverse of forks:** duplicate hubs collapse into one, with the other's wording kept as an alias and its placements carried over.
6. **Edit wars trigger proposal mode.** A hub reverted back and forth stops taking immediate edits; changes become proposals that need bridged ratings. Once there are enough users, this can become the default for popular hubs.

## Key user features

The hub page is the product: most visitors arrive from a shared link or a search and never go past one page.

**Hub page, top to bottom**

1. The question or claim.
2. A 2 to 3 line neutral summary.
3. Coverage strip (question hubs) or Supports / Challenges / Context strength (claim hubs).
4. Statements grouped by topic, each showing its band, source, and status, with a prominent measured-how badge (data series and date range) inline next to every numeric statement, so methodology differences explain themselves at a glance.
5. Related questions.
6. "Have better evidence? Add it." Visible on every hub, never buried.

**Features for the primary goal**

- **"No evidence yet" state.** A claim with nothing attached shows an empty Supports column. Not "you're wrong," but "here's the space for your evidence, and it's empty."
- **Anyone can create a hub,** including for their own claim.
- **Argument trails.** Save the path of hubs from a debate (A, then B, then C, then back to A) and share it as one link. A circular argument is obvious when drawn.
- **Share links.** Clean URLs and a preview card (question plus evidence strength), so a text message link looks worth tapping.

**Search.** Keyword search at launch. Later, meaning-based claim matching so a paraphrase ("Biden wrecked the economy") finds the right hub.

## Business model and licensing

Reading and contributing are free forever; any revenue comes from the platform around the content, and the decisions that keep that possible are made now.

**Never charge for** reading or contributing. Paying to see or add evidence puts neutrality in question.

**Revenue options, best fit first**

| Option | Who pays | Notes |
| --- | --- | --- |
| API and MCP access | AI tools, developers | Free tier with rate limits, paid for volume. Makes the site what AIs cite. |
| Bulk data and research access | Journalists, researchers | Exports, history, change feeds |
| Classroom accounts | Teachers, schools | Private hubs per class, like Kialo Edu |
| Embeds | News sites, blogs | Hub widget; paid tier for no branding or high traffic |
| Donations or supporter tier | Readers | Ad-free and a badge, no extra powers |
| Ads (last resort) | Advertisers | Political content earns low rates and ads raise "who's paying?" questions. Non-political, contextual only. |

**Decide now**

- **Code: AGPL.** Open for trust; anyone running a modified copy as a service must publish their changes.
- **Content: CC BY-SA,** like Wikipedia. Contributors know their work stays open.
- **API-first.** The site's own frontend uses the public API, so paid API access later costs almost nothing.
- **Accounts and usage metering from day one,** even with nothing billed. Rate limits also cap LLM check costs.
- **Terms of service** with a contributor content license and a takedown process, before launch.

## Architecture

One SvelteKit app and one Postgres database in Docker on the existing Hetzner VPS, behind Caddy, with a background worker for automated checks.

```mermaid
flowchart LR
  R[Readers<br/>browser, shared links] --> C[Caddy<br/>HTTPS, routing]
  A[AI tools<br/>API and MCP clients] --> C
  subgraph VPS[Hetzner VPS, Docker]
    C --> S[SvelteKit app<br/>pages + public API<br/>auth, rate limits, metering]
    S --> P[(Postgres<br/>versioned tables<br/>public data dump<br/>pgvector later)]
    S -- queues checks --> W[Check worker<br/>link check + archive<br/>quote match<br/>AI fit check<br/>auto tier lookup]
    W -- writes flags --> P
  end
  W --> WB[Wayback Machine]
  W --> L[LLM API]
  W --> D[Crossref / DOI]
```

The app serves both pages and the public API, so the site is its own first API customer. Checks run in the worker so a slow archive or LLM call never blocks a submission; results land as flags on the statement.

- **Why SvelteKit:** frontend and API in one project, simpler than Next.js for a new developer.
- **Why Postgres from day one:** open contribution needs a real database; recursive queries handle evidence chains, and pgvector adds meaning-based search later without a new service.
- **Scaling path:** stateless app (multiple copies behind Caddy), scores computed on write and cached, read replicas, then managed Postgres. Moderation, not the database, is the likely bottleneck.

## Roadmap

Phase 1 by Christmas as a soft target, keeping its full architecture rather than cutting scope (phase 2 if time allows); everything that depends on many raters waits until there are users to rate.

```mermaid
flowchart LR
  P1[1 Core<br/>accounts + hubs, statements + sources<br/>version history, open submission<br/>share links, no-evidence state] -->|Christmas target:<br/>usable by my brother| P2[2 Auto checks<br/>link + archive, quote match<br/>AI fit check, auto tier<br/>duplicate hints]
  P2 --> P3[3 Ratings<br/>rate fit and placement<br/>side strength, coverage<br/>argument trails]
  P3 -->|Gate: enough users,<br/>many raters per item| P4[4 Trust<br/>integrity + accuracy scores<br/>hidden tests, bridging<br/>reputation tiers]
  P4 --> P5[5 Search + API<br/>claim matching, pgvector<br/>paid API tiers, MCP server]
```

Each phase is usable on its own. Phases 1 and 2 make the site genuinely open, with automated checks standing in for a gatekeeper. Phases 3 and 4 do little with only a handful of users, so they follow real usage rather than the calendar. There is no fixed deadline past Christmas: it takes as long as it takes.

Full task list by phase: [tasks.md](tasks.md)

## Risks and open questions

The biggest risks are an empty site and a gamed site; code is the easy part.

**Risks**

- **Cold start.** Ratings and bridging do nothing with three users. Mitigation: automated checks carry trust early; seed hubs on the arguments that actually come up.
- **Sock puppets and brigading.** Politics attracts organized groups. Mitigation: account cost, low weight for new accounts, bridging.
- **Duplicate hubs.** Kialo's messiest content problem. Mitigation: duplicate suggestions at hub creation, merge tools.
- **Defamation.** Statements about named people can draw lawsuits. Mitigation: stricter sourcing for statements about individuals, takedown process, terms of service.
- **LLM cost and error.** The AI fit check costs money per submission and can be wrong. Mitigation: rate limits, flags only (never blocks), reasoning shown.
- **Perceived bias.** "It's Matt's site." Mitigation: everything in Core principles, plus seeding statements that cut against my own views.
- **Competition from AI answer engines.** Differentiators: same answer for everyone however it's phrased, cross-spectrum ratings, persistent and correctable content, and serving as a source AIs cite.

**Open questions**

- Status weights and band thresholds need testing against real disagreements.
- How should coverage be defined for a question hub: by parts the hub author lists, or inferred from topics?
- When does a disputed statement get resolved, and by whom?
- Phone verification: needed at launch or only if abuse appears?
- Proposal mode thresholds: how many reverts trigger it, and how popular a hub must be before it becomes the default.

**Lessons from the spreadsheet prototype** (7 hubs, 37 statements, 30 sources, Nov 2026; see `../prototype/`)

- Grouping by upstream source collapsed nine wage statements into one "independent source," though they answered different parts of the question. Led to coverage scoring for question hubs.
- Strong numbers turned up on weak sources (a correct BLS figure via a partisan site). Led to primary vs citing source.
- Most conflicts were methodology, not lies. Led to measured-how fields.
- The claim hub came out balanced (Supports and Challenges both moderate). Per-side strength works as intended.
- Data goes stale fast (monthly CPI, annual job revisions). Provisional status and as-of dates are required, not optional.
