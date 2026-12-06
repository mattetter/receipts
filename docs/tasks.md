# Tasks

Every task needed to go from nothing to the full product, in build order; phase 1 is the Christmas target, and each phase ends with a "done when" check.

Living version: https://claude.ai/artifact/H3RwsK4MmGJbFqXL4717zP (Tasks tab)

## Phase 0: Setup

Done when: a "hello world" SvelteKit page backed by Postgres is live on a subdomain, deployed by one command, with nightly backups.

- [ ] Pick a project name (done: Receipts) and register a domain (or use a mattetter.com subdomain for now)
- [ ] Create the GitHub repo; add AGPL-3.0 license, README, `.gitignore`
- [x] Write `CONTENT_LICENSE.md` stating contributions are CC BY-SA 4.0
- [x] Scaffold SvelteKit with TypeScript
- [x] Choose a database layer (Drizzle ORM recommended: typed queries, plain SQL migrations)
- [x] Local dev: `docker compose` with Postgres; `.env.example` for secrets
- [x] Production Dockerfile for the app
- [ ] Compose file on the VPS: app + Postgres, private network, Postgres not exposed publicly
- [ ] Caddy route for the subdomain with HTTPS
- [ ] Deploy script or GitHub Action (build image, push, restart on VPS)
- [ ] Nightly `pg_dump` backup to off-server storage (e.g., Hetzner Storage Box); test one restore
- [ ] Basic error logging and uptime check

## Phase 1: Core (Christmas target)

Done when: my brother can open a shared hub link, see sourced statements with their bands, and add his own hub or statement without my involvement.

**Data model**

- [x] Schema: users, hubs, statements, sources, hub_statements (placements), statement_links (evidence), hub_links (related questions)
- [x] Versioning: `*_versions` tables (valid_from, valid_to, edited_by, reason); edits close the old row and insert a new one
- [x] Status fields and `status_events` with `known_since`
- [x] Measured-how fields on statements: data series, start date, end date
- [ ] Primary source and optional citing source on statements
- [x] Tier ladder and status weights as a config table, not hardcoded
- [x] Database guard against evidence-link cycles
- [x] Seed script that imports the 7 hubs from the spreadsheet prototype (`npm run db:seed`)

**Scoring**

- [ ] Statement credibility (quality × fit × status weight, one level of inheritance)
- [ ] Per-side strength with the quality ceiling and upstream grouping
- [ ] Recompute on write; store results; band thresholds in config
- [ ] Unit tests: 20 weak sources vs 1 strong source, duplicates from one upstream, a retracted source

**Accounts**

- [ ] Email and password sign-up and sign-in (argon2id); new accounts can write right away with low weight and tight limits; email confirmation later; password reset
- [ ] Rate limits per account and per IP
- [ ] Account age and activity recorded for later weighting

**API (the site uses it too)**

- [ ] Read endpoints: hub, statement, source, search
- [ ] Write endpoints: create hub, add statement, attach statement to hub, edit with reason
- [ ] Usage metering per account

**Pages**

- [ ] Home: search first; no results offers "Create this as a claim or question"; below it a changing mix of popular hubs and their neighbors
- [ ] Hub page: question, summary, strength strip, statements grouped by topic and sorted by credibility, weak statements collapsed, related questions, "Add evidence" button
- [ ] "No evidence yet" state for an empty side
- [ ] Add-statement page (one page, sections appear as you go): source first with auto-detected type and dataset, exact quote, one-sentence statement with tips and loaded-word flags, measured-how only when there's a number, relevance as three choices, duplicate check offering "add my source to it", live preview
- [ ] Create-hub page: question or claim, claims kept as written, live duplicate suggestions, optional connect (supports / challenges / context / related), offer to start the neutral question
- [ ] Statement detail page: source, tier, fit, status, version history
- [ ] Public changelog page; public admin log page
- [ ] "How Receipts works" page in plain language, linked from every band, with the exact formula at the bottom
- [ ] Band reason codes: record the limiting factor while scoring; sentence templates; source types shown in plain words
- [ ] Local map at the top of each hub page, collapsed by default; list fallback on phones
- [ ] Show the claim page to 3 people and ask: what is this page telling you, and why does this side say Moderate?
- [ ] Keyword search (Postgres full-text)
- [ ] Share links: clean URLs, Open Graph preview card showing the question and strength
- [ ] Mobile layout check (most links get opened on phones)

**Legal minimum**

- [ ] Terms of service with the contributor content license
- [ ] Takedown request form and process
- [ ] Privacy policy

## Phase 2: Automated checks

Done when: every new statement gets link, archive, quote, fit, and tier checks within minutes, shown as flags with reasons, and nothing is ever blocked automatically.

- [ ] Background job queue (pg-boss: runs on Postgres, no extra service)
- [ ] Worker container in the compose file
- [ ] Flags table: statement, check type, result, reasoning, checked_at
- [ ] Link check: status code, redirects; re-check periodically for link rot
- [ ] Archive: submit to the Wayback Machine, store the snapshot URL
- [ ] Fetch and store page text for later checks (respect robots.txt)
- [ ] Quote and number match: does the stated number or text appear on the page?
- [ ] AI fit check: prompt, model choice, structured output (supports / partly / doesn't, plus reasoning)
- [ ] AI check budget: per-account daily cap, global monthly cap, caching by source and statement
- [ ] Evaluate the AI check on the prototype's 37 statements before trusting it
- [ ] Auto tier: domain list (government data agencies, IFCN fact-checkers, known advocacy orgs) as editable config
- [ ] DOI detection and Crossref lookup for peer-reviewed status
- [ ] Retraction check (Retraction Watch data via Crossref)
- [ ] Citation count adjustment via OpenAlex, normalized by field and year
- [ ] Duplicate hints: similar hub titles and statements shown at creation time
- [ ] Show flags on statement cards and the statement detail page
- [ ] "Upgrade this source" task list: statements citing a weak source for primary data

## Phase 3: Ratings and hub structure

Done when: users' ratings, not the defaults, set fit and placement, and hubs can be forked, merged, and reworded under the wording rules.

**Ratings**

- [ ] Ratings table: user, target (statement fit, placement relation, placement relevance), value, statement version, created_at
- [ ] Rating UI on statement cards (quick, one tap per question)
- [ ] Aggregate ratings into fit and placement (simple weighted average until phase 4)
- [ ] Coverage for question hubs: hub author lists the parts; statements are tagged to parts
- [ ] Disputed status workflow: who can mark it, how it resolves
- [ ] Notify contributors when their statement is flagged, rated down, or superseded

**Hub structure**

- [ ] Small edits with AI meaning-change check; history and one-click revert
- [ ] Fork flow for meaning changes, auto-linked as related
- [ ] Claim hubs: typo-only edits; "add neutral question hub" button
- [ ] Merge tool: combine duplicates, keep aliases, carry placements, redirect URLs
- [ ] Search aliases from old wordings

**Argument trails**

- [ ] Save a sequence of hubs as a trail; share as one link
- [ ] Trail page drawn as a path, with loops highlighted

**Contributor profiles**

- [ ] Public profile: contributions, ratings count, account age (tiers come in phase 4)

## Phase 4: Trust

Start when: most active statements have ratings from several users. Done when: ratings are weighted by reputation and bridging, and a sock-puppet test can't move a hub's bands.

- [ ] Integrity score: computed from checkable failures (dead or fake sources, quotes not on the page, failed integrity tests)
- [ ] Accuracy score per topic: agreement with bridged consensus, judged on what was known at the time
- [ ] Hidden test items: test bank table, random insertion into rating queues, never marked as tests
- [ ] Build the integrity test bank (checkable "does this page say X?" items)
- [ ] Build the accuracy test bank (settled judgment calls)
- [ ] Study the open-source Community Notes algorithm; adapt it to fit and placement ratings
- [ ] Bridged weighting replaces the simple average from phase 3
- [ ] Reputation tiers (about five), recomputed in batches (weekly at first, then daily)
- [ ] New-account weighting: low influence until a track record exists
- [ ] Bonus for strong evidence added against one's usual side
- [ ] Proposal mode for hubs with edit wars; thresholds in config
- [ ] Abuse simulation: scripted fake accounts brigade a test hub; confirm bands don't move
- [ ] Optional phone verification, if abuse appears

## Phase 5: Search, API, and revenue

Done when: a paraphrased claim finds the right hub, outside developers and AI tools can query hubs with API keys, and paid tiers can be switched on.

- [ ] Enable pgvector; generate embeddings for hubs and statements on write
- [ ] Meaning-based claim matching in search, blended with keyword search
- [ ] Use embeddings to improve duplicate hints from phase 2
- [ ] Public API docs (OpenAPI spec)
- [ ] API keys, per-key rate limits, usage dashboard
- [ ] MCP server exposing hub search and hub read
- [ ] Public data dump: weekly export of hubs, statements, sources, ratings (anonymized), and history
- [ ] Embed widget for a single hub
- [ ] Donations or supporter tier
- [ ] Billing (Stripe) for paid API tiers, only once there is demand
- [ ] Classroom accounts with private hubs, only if teachers ask

## Ongoing: content, legal, operations

These run alongside every phase; content matters more than code for whether anyone uses the site.

**Content**

- [ ] Write the neutral-wording style guide (before phase 1 launch)
- [ ] List the 15 to 20 arguments most likely at the holiday table
- [ ] Seed those hubs with the strongest evidence for every side, including statements that cut against my own views
- [ ] Replace weak citing sources in the prototype with primary data links
- [ ] Refresh provisional statements after monthly releases (CPI, jobs) and annual revisions

**Legal**

- [ ] Stricter sourcing rule for statements about named individuals
- [ ] Review takedown requests within a set time; log every decision publicly

**Operations**

- [ ] Watch LLM and server costs monthly
- [ ] Monitor for spam and brigading patterns
- [ ] Show my brother the site; note what he ignores or objects to, and adjust
