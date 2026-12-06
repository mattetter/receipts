# Receipts: Schema Design

Draft for review, Dec 2026. Nothing here is code yet. The spreadsheet version, with live scoring
examples, is at https://claude.ai/artifact/5yyBwYBEGtbYkA6uEnHh25 and stays in sync with this file.

## Design decisions

- **Statements are reusable.** One statement can sit on many hubs. Its credibility is shared; its topic,
  relation and relevance are set separately on each hub (`hub_statements`).
- **A statement can have many sources.** Fit ("does this source say this?") is stored per source, in
  `statement_sources`. Extra sources add weight up to a cap set by the best source's tier.
- **Shared upstream data is a table.** `datasets` (e.g. BLS CPI-U, or one report). The dataset is set
  on each citation (`statement_sources`), not on the source, because one article can cite several
  datasets. Citations that trace to the same dataset count as one piece of evidence; with no
  dataset, citations of the same source count as one.
- **Hubs link to hubs** in one table, `hub_edges`, with a relation: `part` (a piece of a question),
  `supports` / `challenges` / `context` (a claim bearing on another claim), or `related` (a suggested next
  question, with a `prompt`). Links are ordered, reusable
  under several parents, have a relevance, and can't loop. This powers the local map on each hub page:
  what the hub feeds into above, what feeds into it below. A parent's coverage strip reads its parts' scores. A parent can
  also hold statements of its own, such as a comparison across parts (e.g. average inflation under Trump I
  vs Biden); such a statement is `derived_from` the statements on each part and shows their measured-how badges.
- **History follows one rule.** Tables whose rows get edited (hubs, hub_edges, statements, sources, statement_sources,
  hub_statements) have a `_versions` table filled by a database trigger: on each update, the old row is
  copied there. Tables that only link two things (statement_links) never delete:
  a row is marked removed, with who and why.
- **Status changes are events.** `status_events` records each change with `known_since` (when the
  world learned it) and `related_statement_id` (the statement it conflicts with, or that replaced it).
- **Scores are cached in their own tables** (`statement_scores`, `hub_scores`), recomputed when inputs
  change, so recalculation never shows up as an edit in history.
- **Reading needs no account; writing does.**
- **New sources start as Commentary** until the domain list or a person places them.

## Tables

| Table | Phase | What it holds | History |
| --- | --- | --- | --- |
| users | 1 | People with accounts | |
| sessions | 1 | Logged-in sessions | |
| email_tokens | 1 | One-time links for confirming email and resetting passwords | |
| citation_checks | 1 | People checking that a citation's quote is on the page and supports the statement | |
| hubs | 1 | Questions and statements | hub_versions |
| hub_edges | 1 | Hub-to-hub links: question parts, and claims supporting/challenging claims; no loops | hub_edge_versions |
| statements | 1 | Short sourced statements, reusable across hubs | statement_versions |
| status_events | 1 | Status changes with known_since and related statement | is history |
| datasets | 1 | Upstream data series for independence grouping | |
| sources | 1 | Documents statements cite: URL, tier, DOI, retraction | source_versions |
| statement_sources | 1 | Sources behind a statement, quoted words, fit per source | statement_source_versions |
| statement_links | 1 | Statement supported by statement; chains to any depth; no loops | removed_at |
| topics | 1 | Topical categories | |
| hub_statements | 1 | A statement placed on a hub: topic, relation, relevance | hub_statement_versions |
| statement_scores, hub_scores | 1 | Cached scores and bands | recomputable |
| source_tiers, status_weights, settings | 1 | Scoring config | |
| admin_log | 1 | Every admin action, with a reason; public | is history |
| api_usage | 1 | Requests per account or visitor per day | |
| check_flags | 2 | Automated check results | is history |
| hub_aliases | 3 | Old wordings and URLs that still resolve | |
| ratings | 3 | People's ratings of fit, relation, relevance | is history |
| trails | 3 | Saved, shareable argument trails | |
| reputation, test_items | 4 | Integrity/accuracy scores; hidden test items | |

## Columns (phase 1)

Shared column sets, used below:
- **versioned**: `version` int (starts at 1), `created_by`, `created_at`, `updated_by`, `updated_at`, `edit_reason`
- **removable**: `created_by`, `created_at`, `removed_at`, `removed_by`, `removed_reason`
- **`_versions` tables**: `version_id` bigint PK, a copy of every column of the row as it was, `valid_to`

**users**: `id` uuid PK · `email` text unique · `password_hash` text (argon2id; email + password login) · `display_name` text · `email_verified_at` timestamptz null (unverified can't write) · `is_admin` bool default false · `created_at`

**sessions**: `id` text PK (hash of the token) · `user_id` → users · `expires_at`

**email_tokens**: `id` text PK (hash of the token in the link) · `user_id` → users · `purpose` enum(verify_email, reset_password) · `email` (the address it was sent to) · `expires_at` (24 hours to confirm, 1 hour to reset) · `created_at`. One live link per person and purpose; used links are deleted.

**citation_checks**: `id` uuid PK · `statement_source_id` → statement_sources · `user_id` → users · `verdict` enum(supports, partly, does_not_support, quote_missing) · `note` text ≤500 null (required when it doesn't support) · `created_at`, `updated_at`. One per person per citation; checking again replaces it. Decided Dec 2026: one check is enough, from anyone confirmed except whoever added the citation; checker names are public. The citation's `fit` = the average of its checks (supports 1, partly 0.6, the other two 0), written through the history trigger with the checker as `updated_by`.

**hubs**: `id` uuid PK · `slug` text unique · `text` text · `kind` enum(question, claim) · `summary` text null · `state` enum(active, merged) · `merged_into` → hubs null · versioned

**hub_edges**: `id` uuid PK · `parent_hub_id` → hubs, `child_hub_id` → hubs (unique together; loop-refusing trigger) · `relation` enum(part, supports, challenges, context, related) · `prompt` text null (for related) · `relevance` numeric(3,2) default 1.00 · `position` int null · versioned + removed_*

**statements**: `id` uuid PK · `text` text (≤ 280 chars) · `measure_series` text null · `measure_start` date null · `measure_end` date null · `as_of` date null · `status` enum(current, provisional, disputed, superseded, retracted), changed only via status_events · versioned

**status_events**: `id` bigint PK · `statement_id` → statements · `from_status`, `to_status` · `related_statement_id` → statements null · `reason` text · `known_since` date. Phase 1: anyone signed in can mark a statement disputed with a reason and the conflicting statement; logged and revertable · `created_by`, `created_at`

**datasets**: `id` uuid PK · `name` text unique · `publisher` text · `url` text null · `created_by`, `created_at`

**sources**: `id` uuid PK · `url` text unique (normalized) · `archive_url` null · `title`, `publisher` null · `published_on` date null · `tier` enum(primary, peer_reviewed, secondary, commentary) default commentary · `tier_set_by` enum(auto, person) · `doi` text unique null · `is_retracted` bool default false · versioned

**statement_sources**: `id` uuid PK, unique (statement_id, source_id) · `statement_id` → statements · `source_id` → sources · `quote` text null · `fit` numeric(3,2) null (null = unreviewed → default_fit) · `dataset_id` → datasets null · versioned + removed_*

**statement_links**: `statement_id` → statements (supported), `supporter_statement_id` → statements (PK together; loop-refusing trigger) · `kind` enum(restates, derived_from): restates = any one supporter is enough, derived_from = all are required · `fit` numeric(3,2) null · removable

**topics**: `id` smallint PK · `name` text unique

**hub_statements**: `id` uuid PK, unique (hub_id, statement_id) · `hub_id` → hubs · `statement_id` → statements · `topic_id` → topics null · `relation` enum(answer, context, supports, challenges) (question hubs: answer/context; claims: supports/challenges/context) · `relevance` numeric(3,2) default 1.00 · versioned + removed_*

**statement_scores**: `statement_id` PK · `credibility` numeric(4,3) · `best_tier` · `reason_code` · `reason_params` jsonb · `computed_at`

**hub_scores**: `hub_id`, `relation` (PK together) · `strength` numeric(4,3) · `band` enum(strong, moderate, weak, none) · `independent_statements` int · `reason_code` · `reason_params` jsonb · `computed_at`

**source_tiers** (`tier`, `weight`, `corroboration_cap`) · **status_weights** (`status`, `weight`) · **settings** (`key`, `value`, `note`)

**admin_log**: `id` bigint PK · `admin_id` → users · `action` text · `target_table`, `target_id` · `reason` text (required, public) · `created_at`

**api_usage**: `subject` text (user id or hashed IP) and `day` date (PK together) · `requests` int

## Scoring

| Tier | Weight | Corroboration cap |
| --- | --- | --- |
| primary (shown as "Official records and original data") | 0.90 | 0.99 (weight + (1 − weight) × weight) |
| peer_reviewed (shown as "Peer-reviewed study") | 0.90 | 0.99 |
| secondary | 0.60 | 0.69, fixed just below Moderate |
| commentary | 0.20 | 0.36 |

Status weights: current 1.0, provisional 0.8, disputed 0.5, superseded 0.3, retracted 0.
Settings: default_fit 0.8, Strong ≥ 0.90, Moderate ≥ 0.70, Weak > 0.

1. **Source weight on a statement** = tier weight × fit (empty fit uses default_fit); 0 if retracted.
2. **combine(items)** (a statement's sources): group by dataset (else by source), keep the strongest per group; then
   `best + (cap of best's tier − best) × (1 − ∏(1 − w) over the other items)`. One item scores its own
   weight; more independent items close part of the gap, never past the cap.
3. **Statement credibility** = max(own, chain) × status weight, where own = combine(source weights) and each
   statement_links link is worth min(link fit, supporter's credibility), worked out recursively. A chain of any
   length is as strong as its weakest link. Loops refused; depth capped at 20. `restates` links take
   the strongest supporter; `derived_from` links take the weakest of all (a comparison is only as strong
   as its weaker half). Adding a link is an edit: logged and revertable.
4. **Side strength** = the weight of its best-supported item (decided Dec 2026). Sources add up behind
   one statement, but different statements never add up: Biden's inflation figure doesn't make Trump's
   more certain, and adding statements (or one junk statement) can't move a band. A statement weighs
   credibility × relevance; a child claim weighs its Supports strength × (1 − its Challenges strength)
   × relevance; a hub linked as context weighs its coverage × relevance.
5. **Band** from the thresholds above.
6. **Question coverage**: each part shows its own band; the question's overall band is its weakest part's.
   A question without parts groups statements by topic.
7. **Independent items** shown on a side = the independent sources behind its best item.
8. **Overall** is computed for questions only. A claim used as a part counts by its better-covered side.
   Hub-to-hub `context` links count on the parent's context side, which never feeds the overall band.
9. **Implementation**: `src/lib/scoring/score.ts` (pure functions, tested by `npm test`);
   `src/lib/server/scoring.ts` loads and saves; `npm run db:score` recomputes everything. "Unchecked"
   is decided by rescoring with every empty fit set to 1 and seeing if the band rises.
10. **Relevance** (0 to 1, on placements and hub links): how directly the item bears on the hub. About 1.0
   answers it directly, 0.6 partly, 0.3 background. Rated by people from phase 3.

| Example | Strength |
| --- | --- |
| 1 official record | 0.90 Strong |
| 2 independent papers | 0.98 Strong |
| 5 independent news reports | 0.69 Weak |
| 20 commentary sources | 0.36 Weak |
| 1 official record, not checked yet | 0.72 Moderate |

## Band reasons

Every band shows one plain sentence saying what holds it back. The scoring code records the limiting
factor as `reason_code` (plus `reason_params`) while it computes; a fixed template turns it into the
sentence. No AI call: same input, same sentence, every time. When several apply, the first in this order wins:

| Order | Code | When | Sentence |
| --- | --- | --- | --- |
| 1 | empty | Nothing on this side | No statements yet. |
| 2 | retracted | The statement itself was retracted (statements only) | This statement was retracted. |
| 3 | superseded | The deciding statement was replaced by newer figures | Based on figures that newer data has replaced. |
| 4 | disputed | The deciding statement is disputed | Credible sources disagree on this. |
| 5 | tier_cap | Best source is news, analysis or opinion | So far only news and analysis, no original data or studies. |
| 6 | weaker_half | A comparison held back by one input | Held back by its weaker half, which cites {source type}. |
| 7 | unchecked | The default fit holds the band down | The strongest evidence is {source type}, but nobody has checked yet that it says this. |
| 8 | provisional | Built on early data | Based on early figures that may be revised. |
| 9 | indirect | The best evidence only partly bears on the hub (relevance below 1) and the band isn't Strong | The best evidence only partly bears on this. |
| 10 | strong | Nothing limiting | Backed by {source type} from {n} independent sources. |

Readers see source types in plain words (official record, peer-reviewed study, news report, opinion),
never tier names or numbers.
