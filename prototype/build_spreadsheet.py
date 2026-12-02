from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.utils import get_column_letter

F = "Arial"
HDR = Font(name=F, bold=True, color="FFFFFF")
HFILL = PatternFill("solid", fgColor="2F3B4C")
INP = Font(name=F, color="0000FF")
BLK = Font(name=F)
GRN = Font(name=F, color="008000")
WRAP = Alignment(wrap_text=True, vertical="top")

wb = Workbook()

def sheet(name, headers, widths):
    ws = wb.create_sheet(name)
    ws.append(headers)
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
        c = ws.cell(row=1, column=i); c.font = HDR; c.fill = HFILL; c.alignment = WRAP
    ws.freeze_panes = "A2"
    return ws

def style_row(ws, r, kinds):
    # kinds: string of i (input), f (formula), g (cross-sheet link)
    for i, k in enumerate(kinds, 1):
        c = ws.cell(row=r, column=i)
        c.font = {"i": INP, "f": BLK, "g": GRN}[k]
        c.alignment = WRAP

# ---------------- README ----------------
rd = wb.active; rd.title = "README"
rd.column_dimensions["A"].width = 110
lines = [
 ("Fact Network prototype: economy by administration", True),
 ("Data gathered Nov 4, 2026. Hand-built test of the hub format before writing any code. Each tab mirrors a table in the planned database.", False),
 ("", False),
 ("Tabs", True),
 ("Hubs: questions or statements that facts attach to.   Hub_Scores: evidence strength per hub and relation (computed).", False),
 ("Hub_Facts: which facts attach to which hub, with topical category + relation.   Facts: sourced statements and their credibility.", False),
 ("Sources: where facts come from.   Tiers: source-quality ladder and status weights.   Fact_Links: evidence links (fact supported by fact).   Hub_Links: suggested related questions.", False),
 ("", False),
 ("Colors", True),
 ("Blue text = human input (edit these). Black = formula. Green = looked up from another tab.", False),
 ("", False),
 ("Scoring (all formulas, so changing an input recalculates everything)", True),
 ("1. Source quality = tier base score (Tiers tab) + optional human adjustment, clamped 0 to 1.", False),
 ("2. Fact own credibility = source quality x fit (does the source actually say this? 0 to 1).", False),
 ("3. Inherited credibility = MIN(best linked fact's credibility, fit). Weakest link: a faithful citation of a strong fact can be as strong as that fact, never stronger than its own fit. (One level deep only in this prototype.)", False),
 ("4. Effective credibility = MAX(own, inherited) x status weight (current 1, provisional 0.8, disputed 0.5, superseded 0.3, retracted 0).", False),
 ("5. Hub_Facts weight = effective credibility x relevance. Within each hub + relation, facts sharing an upstream data source count once (only the strongest).", False),
 ("6. Strength per hub + relation = 1 - product of (1 - weight) over independent facts. Diminishing returns; never exceeds 1.", False),
 ("", False),
 ("Caveats", True),
 ("Fit, relevance, tiers, and status weights are DRAFT judgments by Claude for testing the format. They need human review, which is the point of the exercise.", False),
 ("Several facts deliberately conflict (e.g., F02 vs F04, F08 vs F09, F28 vs F30) or come from weak sources, to test how the scoring handles them.", False),
 ("Time-sensitive: October 2026 CPI is due Nov 10, 2026; jobs figures get annual benchmark revisions.", False),
 ("Upstream codes group facts by original data (e.g., BLS-CPI). Ten articles quoting the same BLS report are one piece of evidence.", False),
]
for i, (t, b) in enumerate(lines, 1):
    c = rd.cell(row=i, column=1, value=t); c.font = Font(name=F, bold=b, size=13 if i == 1 else 10); c.alignment = Alignment(wrap_text=True)

# ---------------- Tiers ----------------
ti = sheet("Tiers", ["Tier", "Base score", "How determined", "Examples"], [42, 12, 22, 60])
tiers = [
 ("Mathematical proof", 1.00, "Human", "Formal derivation"),
 ("Primary official data", 0.95, "Auto (agency domain list)", "BLS, BEA, Treasury, CBO releases"),
 ("Peer-reviewed research", 0.90, "Auto (DOI lookup)", "American Economic Review paper"),
 ("Nonpartisan research org", 0.80, "List + human", "CRFB, CRS"),
 ("Professional fact-checker", 0.75, "List (IFCN signatories)", "FactCheck.org, Snopes, Gigafact"),
 ("Expert in field / university research", 0.70, "Human", "Economist quoted on own specialty; university research center"),
 ("News with editorial standards", 0.60, "List + human", "Axios, Newsweek, Reuters syndication"),
 ("Opinion column, major outlet", 0.50, "Human", "Bloomberg Opinion"),
 ("Encyclopedia / tertiary", 0.50, "Auto (domain)", "Wikipedia"),
 ("Government communications (political)", 0.35, "Auto (domain)", "White House press releases"),
 ("Advocacy / partisan org", 0.35, "List + human", "Heritage, NewsBusters"),
 ("Unvetted site / blog / aggregator", 0.20, "Default", "Personal blogs, SEO aggregators"),
 ("Social post / anecdote", 0.05, "Default", "Your buddy's Facebook post"),
]
for t in tiers:
    ti.append(list(t)); r = ti.max_row; style_row(ti, r, "iiii"); ti.cell(row=r, column=2).number_format = "0.00"
TIER_LAST = ti.max_row
ti.cell(row=TIER_LAST + 2, column=1, value="Status").font = Font(name=F, bold=True)
ti.cell(row=TIER_LAST + 2, column=2, value="Weight").font = Font(name=F, bold=True)
ti.cell(row=TIER_LAST + 2, column=4, value="Meaning").font = Font(name=F, bold=True)
STATUS_START = TIER_LAST + 3
statuses = [("current", 1.0, "Best available"), ("provisional", 0.8, "Early data expected to be revised"),
            ("disputed", 0.5, "Credible sources disagree; needs resolution"), ("superseded", 0.3, "Newer data replaced it; nobody penalized"),
            ("retracted", 0.0, "Source withdrawn or shown wrong")]
for i, (s, w, m) in enumerate(statuses):
    r = STATUS_START + i
    ti.cell(row=r, column=1, value=s); ti.cell(row=r, column=2, value=w); ti.cell(row=r, column=4, value=m)
    style_row(ti, r, "iiii")
STATUS_END = STATUS_START + len(statuses) - 1
TIER_RNG = f"Tiers!$A$2:$A${TIER_LAST}"; TIER_VAL = f"Tiers!$B$2:$B${TIER_LAST}"
ST_RNG = f"Tiers!$A${STATUS_START}:$A${STATUS_END}"; ST_VAL = f"Tiers!$B${STATUS_START}:$B${STATUS_END}"

# ---------------- Sources ----------------
so = sheet("Sources", ["source_id", "Title", "Publisher", "URL", "Tier", "Lean (self-evident only)", "Adjustment", "Quality", "Notes"],
           [10, 46, 24, 50, 32, 20, 11, 9, 40])
sources = [
 ("S01", "Consumer Price Index, September 2026", "Bureau of Labor Statistics", "https://www.bls.gov/cpi/", "Primary official data", "", ""),
 ("S02", "Measuring the Economy Under Donald Trump and Joe Biden", "The Dispatch", "https://thedispatch.com/?p=63208", "News with editorial standards", "", ""),
 ("S03", "Inflation under 3.0% every month since Biden's exit", "NewsBusters (Media Research Center)", "https://newsbusters.org/node/290424", "Advocacy / partisan org", "Conservative media watchdog", "Correct-looking BLS numbers from a weak source: should someone link the BLS release directly?"),
 ("S04", "Trump Economy vs. Biden Economy vs. Trump 2nd Term", "uspollingdata.com", "https://uspollingdata.com/news/trump-economy-vs-biden-economy/", "Unvetted site / blog / aggregator", "", "Its 20.1% CPI figure conflicts with other sources"),
 ("S05", "How Trump approval rating, inflation stands", "Newsweek", "https://www.newsweek.com/how-trump-approval-rating-inflation-stands-shares-positive-chart-12303132", "News with editorial standards", "", "Quotes Georgetown finance professor Francesco D'Acunto"),
 ("S06", "Biden job gains compared with Obama, Trump", "Axios", "https://www.axios.com/2025/01/10/iden-job-gains-obama-trump", "News with editorial standards", "", "Published before 2025 benchmark revisions"),
 ("S07", "Trump's worst jobs record (fact check)", "Snopes", "https://www.snopes.com/fact-check/trump-worst-jobs-record/", "Professional fact-checker", "", ""),
 ("S08", "Biden Makes Flawed Comparisons With Trump", "FactCheck.org", "https://www.factcheck.org/2026/03/biden-makes-flawed-comparisons-with-trump/", "Professional fact-checker", "", ""),
 ("S09", "Did Biden create 2.2 million jobs compared with 185,000 under Trump?", "Media Bias/Fact Check", "https://mediabiasfactcheck.com/fact-check-did-biden-create-2-2-million-jobs-compared-with-185000-under-trump/", "Professional fact-checker", "", "Summarizes FactCheck.org"),
 ("S10", "Fact check: Biden administration only one to add jobs every month", "Yahoo News (syndicated fact check)", "https://www.yahoo.com/news/fact-check-yes-biden-administration-023000278.html", "Professional fact-checker", "", ""),
 ("S11", "How the U.S. Economy Performed During Trump 1.0 and Biden's Four Years", "Currency Thoughts (blog)", "https://currencythoughts.com/2025/02/11/how-the-u-s-economy-performed-during-trump-1-0-and-bidens-four-years/", "Unvetted site / blog / aggregator", "", ""),
 ("S12", "Trump and Biden: The National Debt", "Committee for a Responsible Federal Budget", "https://www.crfb.org/papers/trump-vs-biden-national-debt", "Nonpartisan research org", "", "June 2024; Biden figures cover only 3 years 5 months"),
 ("S13", "Trump added twice as much to national debt as Biden", "Washington Times", "https://m.washingtontimes.com/news/2024/jun/25/donald-trump-added-twice-as-much-to-national-debt-/", "News with editorial standards", "", "Reports CRFB figures"),
 ("S14", "U.S. National Debt by President", "ThePricer", "https://www.thepricer.org/u-s-national-debt-by-president-who-added-the-most/", "Unvetted site / blog / aggregator", "", "Cites Congressional Research Service series"),
 ("S15", "US debt crosses $40 trillion threshold", "Deccan Chronicle (Reuters)", "https://www.deccanchronicle.com/world/americas/us-debt-crosses-40-trillion-threshold-after-doubling-under-trump-and-biden-1980732", "News with editorial standards", "", ""),
 ("S16", "The Left's $7 Trillion Lie (commentary, Stephen Moore)", "Heritage Foundation", "https://www.heritage.org/node/25157306", "Advocacy / partisan org", "Conservative think tank", "Commentary"),
 ("S17", "Is Biden's economy overstimulated? Not compared with Trump's (Justin Fox)", "Bloomberg Opinion", "https://www.bloomberg.com/opinion/articles/2024-10-03/is-biden-s-economy-overstimulated-not-compared-with-trump-s", "Opinion column, major outlet", "", "Paywalled"),
 ("S18", "U.S. economic performance by presidential party", "Wikipedia", "https://www.wikipedia.org/wiki/U.S._economic_performance_by_presidential_party", "Encyclopedia / tertiary", "", "Cites Washington Post"),
 ("S19", "Harris, Trump and the economy: just the facts", "The Philadelphia Citizen", "https://thephiladelphiacitizen.org/harris-trump-and-the-economy-just-the-facts/amp", "News with editorial standards", "", ""),
 ("S20", "FactChecking Trump's rapid-fire prime-time address", "FactCheck.org", "https://www.factcheck.org/2025/12/factchecking-trumps-rapid-fire-prime-time-address/", "Professional fact-checker", "", "Dec 2025"),
 ("S21", "Did real wages increase under Trump more than any modern president?", "Gigafact", "https://gigafact.org/fact-briefs/did-real-wages-increase-under-donald-trump-more-than-any-other-modern-president/", "Professional fact-checker", "", ""),
 ("S22", "Trump's Numbers, Second Term (newsletter)", "FactCheck.org via politicalemails.org archive", "https://politicalemails.org/messages/2106020", "Professional fact-checker", "", "Archive copy; original article would be better"),
 ("S23", "Real wages up 1.9% in Trump's first year back in office", "Washington Examiner", "https://www.washingtonexaminer.com/?p=4457865", "Opinion column, major outlet", "", ""),
 ("S24", "Trump's big brag implodes", "The Daily Beast (citing Axios)", "https://www.thedailybeast.com/trumps-big-brag-implodes-in-disastrous-reversal/", "News with editorial standards", "", "Secondhand: Axios is the better source to add"),
 ("S25", "Real wages surge, price relief reaches Americans", "The White House", "https://www.whitehouse.gov/articles/2026/02/president-trump-delivers-another-inflation-win-real-wages-surge-price-relief-reaches-americans", "Government communications (political)", "Administration (R)", ""),
 ("S26", "The President doesn't actually impact the economy that much (Geoff Colvin)", "Fortune", "https://fortune.com/2020/10/12/us-economy-president-impact-trump", "News with editorial standards", "", "Summarizes Blinder & Watson, AER 2016, doi:10.1257/aer.20140913"),
 ("S27", "How much can the president influence the economy?", "Newswise (Wake Forest, Robert Whaples)", "https://www.newswise.com/articles/how-much-can-the-president-influence-the-economy-only-a-little-says-an-economic-historian", "Expert in field / university research", "", "Older piece"),
 ("S28", "A president's economic decisions matter, eventually", "FiveThirtyEight", "https://fivethirtyeight.com/features/a-presidents-economic-decisions-matter-eventually", "News with editorial standards", "", "2016"),
 ("S29", "Does the President Really Affect the US Economy?", "Georgia Tech", "https://iac.gatech.edu/featured-news/2024/10/president-affect-us-economy", "Expert in field / university research", "", "University news about faculty research"),
 ("S30", "Inflation and wages, 2025", "Private Enterprise Research Center, Texas A&M", "https://perc.tamu.edu/blog/2026/02/inflation-wages-2025.html", "Expert in field / university research", "", ""),
]
for s in sources:
    sid, title, pub, url, tier, lean, notes = s
    so.append([sid, title, pub, url, tier, lean, 0, None, notes]); r = so.max_row
    so.cell(row=r, column=8, value=f"=MAX(0,MIN(1,IFERROR(INDEX({TIER_VAL},MATCH(E{r},{TIER_RNG},0)),0)+G{r}))")
    style_row(so, r, "iiiiiiifi"); so.cell(row=r, column=8).number_format = "0.00"
SO_LAST = so.max_row
dv = DataValidation(type="list", formula1=f"={TIER_RNG}", allow_blank=True); so.add_data_validation(dv); dv.add(f"E2:E200")

# ---------------- Facts ----------------
fa = sheet("Facts", ["fact_id", "Fact", "source_id", "Upstream data", "Source quality", "Fit", "Own credibility",
                     "Best linked credibility", "Inherited", "Status", "Status weight", "Effective credibility", "As of", "Notes"],
           [8, 62, 10, 18, 10, 7, 11, 11, 10, 12, 10, 11, 12, 40])
facts = [
 ("F01", "Consumer prices (CPI-U) rose about 7.8% cumulatively from Jan 2017 to Jan 2021, Trump's first term.", "S02", "BLS-CPI", 0.95, "current", "2024", ""),
 ("F02", "Consumer prices rose 21.5% from Jan 2021 to Jan 2025, Biden's term.", "S03", "BLS-CPI", 0.95, "current", "2025-08", "Weak source for a strong number: candidate for a direct BLS link"),
 ("F03", "The 12-month inflation rate averaged 1.9% across Trump's first-term months and 5.0% across Biden's.", "S03", "BLS-CPI", 0.9, "current", "2025-08", ""),
 ("F04", "Cumulative CPI inflation was 20.1% over Biden's term.", "S04", "BLS-CPI", 0.95, "disputed", "2026", "Conflicts with F02 (21.5%). The BLS index values would settle it."),
 ("F05", "CPI-U rose 3.7% in the 12 months ending September 2026, up from 3.4% in August.", "S01", "BLS-CPI", 1.0, "current", "2026-10-14", "October CPI due Nov 10, 2026"),
 ("F06", "Comparing cumulative inflation over different lengths of time is misleading because inflation compounds; fair comparisons use the same time span.", "S05", "Expert-DAcunto", 0.9, "current", "2026", "Relevant to charts comparing a partial term with full terms"),
 ("F07", "In the first year of Trump's second term, wages grew 3.7% while prices rose 2.4%.", "S30", "BLS-RealEarnings", 0.95, "current", "2026-02", ""),
 ("F08", "About 2.1 million jobs were lost over Trump's first term, though about 6.6 million were added in his first three, pre-pandemic years.", "S06", "BLS-CES", 0.95, "current", "2025-01", "Differs from F09 by start/end month"),
 ("F09", "Measured from Feb 2017 to Dec 2020, payroll employment ended about 3.3 million jobs lower.", "S07", "BLS-CES", 0.9, "current", "2024", "Different endpoints than F08"),
 ("F10", "About 16.1 million jobs were added over Biden's term (figure reported before benchmark revisions).", "S06", "BLS-CES", 0.95, "provisional", "2025-01", "Later revisions lowered 2024 job growth (see F12)"),
 ("F11", "Roughly 9 million of the jobs added early in Biden's term were a catch-up from pandemic losses rather than new growth.", "S10", "BLS-CES", 0.85, "current", "2025", ""),
 ("F12", "Revised BLS data show employment grew about 1.2 million from Jan 2024 to Jan 2025, not the 2.2 million originally reported.", "S09", "BLS-CES", 0.95, "current", "2026-03", ""),
 ("F13", "Employment rose about 359,000 in the first full year of Trump's second term (Jan 2025 to Jan 2026).", "S08", "BLS-CES", 1.0, "current", "2026-03", ""),
 ("F14", "Leaving out the pandemic years (2020 and 2021), annual job growth was about 1.4% under Trump and 2.0% under Biden.", "S11", "BLS-CES", 0.9, "current", "2025-02", "Blog: fine number, weak source"),
 ("F15", "Laws and executive actions approved by Trump in his first term added an estimated $8.4 trillion to 10-year borrowing; Biden's added $4.3 trillion through June 2024.", "S12", "CRFB-2024", 1.0, "current", "2024-06", "Policy-cost estimate, not change in actual debt"),
 ("F16", "Excluding pandemic relief, CRFB's estimates are $4.8 trillion for Trump and $2.2 trillion for Biden.", "S13", "CRFB-2024", 0.9, "current", "2024-06", "Same upstream report as F15"),
 ("F17", "Debt held by the public rose $7.2 trillion during Trump's first term.", "S12", "Treasury-Debt", 1.0, "current", "2024-06", ""),
 ("F18", "Gross federal debt rose about $7.8 trillion in Trump's first term and $8.45 trillion in Biden's; debt-to-GDP rose from about 95% to 126% under Trump, the largest rise, driven largely by COVID.", "S14", "Treasury-Debt", 0.85, "current", "2026", "Aggregator citing CRS"),
 ("F19", "Gross federal debt passed $40 trillion in 2026, having risen $11.6 trillion across Trump's two terms and $8.4 trillion during Biden's term.", "S15", "Treasury-Debt", 0.95, "current", "2026", ""),
 ("F20", "A Heritage commentary argues CBO's debt projections rose $7.2 trillion after Trump left office because of Biden's policies.", "S16", "CBO-Projection", 0.85, "current", "2024-07", "Contested attribution"),
 ("F21", "Real GDP grew at a 3.1% annualized pace under Biden versus 2.1% under Trump's first term; the pandemic dragged down Trump's figure and the rebound lifted Biden's.", "S17", "BEA-GDP", 0.95, "current", "2024-10", ""),
 ("F22", "Real GDP growth averaged about 2.5% in Trump's first three, pre-pandemic years.", "S18", "BEA-GDP", 0.9, "current", "2024", ""),
 ("F23", "Real GDP grew 5.7% in 2021, Biden's first year, and averaged 3.6% over his first three years.", "S19", "BEA-GDP", 0.95, "current", "2024", ""),
 ("F24", "Real GDP grew 1.85% per year in Trump's first term and 3.17% per year in Biden's.", "S11", "BEA-GDP", 0.95, "current", "2025-02", "Method differs from F21"),
 ("F25", "Average weekly earnings of private-sector workers rose 16.7% over Biden's four years, but prices rose more, so real weekly earnings fell 4%.", "S20", "BLS-RealEarnings", 1.0, "current", "2025-12", ""),
 ("F26", "Year-over-year wage growth has outpaced inflation since June 2023.", "S20", "BLS-RealEarnings", 1.0, "current", "2025-12", ""),
 ("F27", "Real wages rose about 7% over Trump's first term, the largest single-term rise since the 1970s; an EPI economist argues the gain was inflated because many low-wage workers lost jobs in 2020.", "S21", "BLS-RealEarnings", 0.95, "current", "2024-04", ""),
 ("F28", "Real weekly earnings of private-sector workers rose 1.4% in the first year of Trump's second term.", "S22", "BLS-RealEarnings", 0.95, "current", "2026-01", ""),
 ("F29", "Real average weekly wages fell nearly 4% over Biden's presidency.", "S23", "BLS-RealEarnings", 0.95, "current", "2026", "Restates F25; inherits its credibility via Fact_Links"),
 ("F30", "Real paychecks rose 1.9% in the first year of Trump's second term.", "S23", "BLS-RealEarnings", 0.9, "disputed", "2026", "Conflicts with F28 (1.4%); likely different measure or months"),
 ("F31", "With 12-month inflation at 4.2% in May 2026, inflation-adjusted wages for most workers were up only about 0.1% since January 2025.", "S24", "BLS-RealEarnings", 0.85, "provisional", "2026-06", "Secondhand from Axios; time-sensitive"),
 ("F32", "Real private-sector earnings outpaced inflation by about $1,400 in Trump's first year back.", "S25", "BLS-RealEarnings", 0.9, "current", "2026-02", ""),
 ("F33", "From Truman through Obama's first term, real GDP grew about 1.8 percentage points faster per year under Democratic presidents.", "S26", "AER-BlinderWatson", 0.9, "current", "2020", "Primary: Blinder & Watson, AER 2016"),
 ("F34", "Blinder and Watson attributed most of that partisan gap to factors presidents have little or no control over, not to presidents' fiscal or monetary policy.", "S26", "AER-BlinderWatson", 0.85, "current", "2020", ""),
 ("F35", "Economic historian Robert Whaples argues presidents' effect on growth is small: growth comes from billions of decisions worldwide and policy tools act slowly.", "S27", "Expert-Whaples", 0.9, "current", "", ""),
 ("F36", "Outside of crises, presidents can do little to boost the economy in the short term, but they have more influence over how growth is distributed.", "S28", "538-2016", 0.9, "current", "2016", ""),
 ("F37", "A Georgia Tech study ranking presidents' economic leadership found that party, education, and business experience did not predict economic outcomes.", "S29", "GT-Taylor", 0.9, "current", "2024-10", ""),
]
for f in facts:
    fid, text, sid, up, fit, status, asof, notes = f
    fa.append([fid, text, sid, up, None, fit, None, None, None, status, None, None, asof, notes]); r = fa.max_row
    fa.cell(row=r, column=5, value=f"=IFERROR(INDEX(Sources!$H$2:$H${SO_LAST},MATCH(C{r},Sources!$A$2:$A${SO_LAST},0)),0)")
    fa.cell(row=r, column=7, value=f"=E{r}*F{r}")
    fa.cell(row=r, column=8, value=f"=_xlfn.MAXIFS(Fact_Links!$D$2:$D$100,Fact_Links!$A$2:$A$100,A{r})")
    fa.cell(row=r, column=9, value=f"=MIN(H{r},F{r})")
    fa.cell(row=r, column=11, value=f"=IFERROR(INDEX({ST_VAL},MATCH(J{r},{ST_RNG},0)),0)")
    fa.cell(row=r, column=12, value=f"=MAX(G{r},I{r})*K{r}")
    style_row(fa, r, "iiiigiffffgfii")
    for col in (5, 6, 7, 8, 9, 11, 12): fa.cell(row=r, column=col).number_format = "0.00"
FA_LAST = fa.max_row
dv2 = DataValidation(type="list", formula1=f"={ST_RNG}", allow_blank=True); fa.add_data_validation(dv2); dv2.add("J2:J300")

# ---------------- Fact_Links ----------------
fl = sheet("Fact_Links", ["from_fact (supported)", "to_fact (supporter)", "Note", "Supporter's own credibility"], [20, 20, 50, 22])
links = [("F29", "F25", "Same claim; Washington Examiner restating FactCheck.org's BLS-based figure")]
for a, b, n in links:
    fl.append([a, b, n, None]); r = fl.max_row
    fl.cell(row=r, column=4, value=f"=IFERROR(INDEX(Facts!$G$2:$G${FA_LAST},MATCH(B{r},Facts!$A$2:$A${FA_LAST},0)),0)")
    style_row(fl, r, "iiig"); fl.cell(row=r, column=4).number_format = "0.00"

# ---------------- Hubs ----------------
hu = sheet("Hubs", ["hub_id", "Hub", "Type", "Wording note"], [8, 70, 11, 50])
hubs = [
 ("H1", "How did inflation compare under Trump's first term, Biden, and Trump's second term so far?", "question", ""),
 ("H2", "How did job growth compare under Trump's first term, Biden, and Trump's second term so far?", "question", "Start/end month changes the answer a lot"),
 ("H3", "How did the federal debt change under Trump and Biden?", "question", "Distinguish actual debt change from cost of policies signed"),
 ("H4", "How did economic growth (real GDP) compare under Trump and Biden?", "question", ""),
 ("H5", "Did paychecks keep up with prices under Trump and Biden?", "question", ""),
 ("H6", "How much does a president actually control the economy?", "question", "Context hub most others link to"),
 ("H7", "Trump was better for the economy than Biden.", "statement", "Statement hub: uses Supports / Challenges / Context"),
]
for h in hubs:
    hu.append(list(h)); style_row(hu, hu.max_row, "iiii")
HU_LAST = hu.max_row

# ---------------- Hub_Facts ----------------
hf = sheet("Hub_Facts", ["hub_id", "fact_id", "Topic", "Relation", "Relevance", "Effective credibility", "Weight",
                         "Upstream", "Weight (tiebreak)", "Strongest in group?", "ln(1 - weight)"],
           [8, 8, 13, 12, 10, 12, 9, 18, 12, 12, 12])
A, C = "Answer", "Context"
S, X = "Supports", "Challenges"
hub_facts = [
 ("H1","F01","Inflation",A,1),("H1","F02","Inflation",A,1),("H1","F03","Inflation",A,0.9),("H1","F04","Inflation",A,1),
 ("H1","F05","Inflation",A,0.9),("H1","F06","Methodology",C,0.8),
 ("H2","F08","Jobs",A,1),("H2","F09","Jobs",A,1),("H2","F10","Jobs",A,1),("H2","F12","Jobs",A,0.8),("H2","F13","Jobs",A,1),
 ("H2","F14","Jobs",A,0.9),("H2","F11","Jobs",C,0.9),
 ("H3","F15","Debt",A,1),("H3","F17","Debt",A,0.9),("H3","F18","Debt",A,1),("H3","F19","Debt",A,1),
 ("H3","F16","Debt",C,0.8),("H3","F20","Debt",C,0.7),
 ("H4","F21","Growth",A,1),("H4","F22","Growth",A,0.9),("H4","F23","Growth",A,0.9),("H4","F24","Growth",A,1),
 ("H4","F33","Attribution",C,0.6),
 ("H5","F25","Wages",A,1),("H5","F26","Wages",A,0.9),("H5","F27","Wages",A,1),("H5","F28","Wages",A,1),("H5","F29","Wages",A,1),
 ("H5","F30","Wages",A,1),("H5","F31","Wages",A,0.9),("H5","F32","Wages",A,0.9),("H5","F07","Wages",A,1),
 ("H6","F33","Attribution",A,1),("H6","F34","Attribution",A,1),("H6","F35","Attribution",A,0.9),("H6","F36","Attribution",A,0.9),
 ("H6","F37","Attribution",A,0.8),
 ("H7","F01","Inflation",S,0.9),("H7","F02","Inflation",S,0.9),("H7","F25","Wages",S,0.8),("H7","F29","Wages",S,0.8),
 ("H7","F27","Wages",S,0.7),("H7","F20","Debt",S,0.6),
 ("H7","F21","Growth",X,0.9),("H7","F23","Growth",X,0.8),("H7","F10","Jobs",X,0.8),("H7","F15","Debt",X,0.8),
 ("H7","F06","Methodology",C,0.7),("H7","F11","Jobs",C,0.8),("H7","F34","Attribution",C,0.9),("H7","F35","Attribution",C,0.8),
]
n = len(hub_facts); HF_LAST = n + 1
rng = lambda col: f"${col}$2:${col}${HF_LAST}"
for hid, fid, topic, rel, relv in hub_facts:
    hf.append([hid, fid, topic, rel, relv]); r = hf.max_row
    hf.cell(row=r, column=6, value=f"=IFERROR(INDEX(Facts!$L$2:$L${FA_LAST},MATCH(B{r},Facts!$A$2:$A${FA_LAST},0)),0)")
    hf.cell(row=r, column=7, value=f"=F{r}*E{r}")
    hf.cell(row=r, column=8, value=f"=IFERROR(INDEX(Facts!$D$2:$D${FA_LAST},MATCH(B{r},Facts!$A$2:$A${FA_LAST},0)),\"\")")
    hf.cell(row=r, column=9, value=f"=G{r}+ROW()*0.000000001")
    hf.cell(row=r, column=10, value=f"=IF(I{r}=_xlfn.MAXIFS({rng('I')},{rng('A')},A{r},{rng('D')},D{r},{rng('H')},H{r}),1,0)")
    hf.cell(row=r, column=11, value=f"=IF(J{r}=1,LN(1-MIN(G{r},0.99)),0)")
    style_row(hf, r, "iiiiiggfgff")
    for col in (5, 6, 7): hf.cell(row=r, column=col).number_format = "0.00"
    hf.cell(row=r, column=9).number_format = "0.00"; hf.cell(row=r, column=11).number_format = "0.000"
dv3 = DataValidation(type="list", formula1='"Answer,Context,Supports,Challenges"', allow_blank=True); hf.add_data_validation(dv3); dv3.add("D2:D500")

# ---------------- Hub_Scores ----------------
hs = sheet("Hub_Scores", ["hub_id", "Hub", "Relation", "Facts", "Independent sources", "Strength", "Band"], [8, 62, 12, 8, 12, 10, 11])
score_rows = [(h, A) for h in ("H1","H2","H3","H4","H5","H6")] + [(h, C) for h in ("H1","H2","H3","H4")] \
    + [("H7", S), ("H7", X), ("H7", C)]
score_rows.sort(key=lambda t: (t[0], ["Answer","Supports","Challenges","Context"].index(t[1])))
for hid, rel in score_rows:
    hs.append([hid, None, rel]); r = hs.max_row
    hs.cell(row=r, column=2, value=f"=IFERROR(INDEX(Hubs!$B$2:$B${HU_LAST},MATCH(A{r},Hubs!$A$2:$A${HU_LAST},0)),\"\")")
    hs.cell(row=r, column=4, value=f"=COUNTIFS(Hub_Facts!{rng('A')},A{r},Hub_Facts!{rng('D')},C{r})")
    hs.cell(row=r, column=5, value=f"=SUMIFS(Hub_Facts!{rng('J')},Hub_Facts!{rng('A')},A{r},Hub_Facts!{rng('D')},C{r})")
    hs.cell(row=r, column=6, value=f"=1-EXP(SUMIFS(Hub_Facts!{rng('K')},Hub_Facts!{rng('A')},A{r},Hub_Facts!{rng('D')},C{r}))")
    hs.cell(row=r, column=7, value=f"=IF(F{r}>=0.9,\"Strong\",IF(F{r}>=0.7,\"Moderate\",IF(F{r}>0,\"Weak\",\"None\")))")
    style_row(hs, r, "igifffff"[:7]); hs.cell(row=r, column=6).number_format = "0.00"
    hs.cell(row=r, column=1).font = BLK; hs.cell(row=r, column=3).font = BLK
r = hs.max_row + 2
hs.cell(row=r, column=1, value="Bands: Strong >= 0.90, Moderate >= 0.70, Weak > 0. Strength = 1 - product of (1 - weight) over independent facts.").font = Font(name=F, italic=True)

# ---------------- Hub_Links ----------------
hl = sheet("Hub_Links", ["from_hub", "to_hub", "Prompt shown to reader"], [10, 10, 60])
hlinks = [("H7","H1","What about prices?"),("H7","H2","What about jobs?"),("H7","H3","What about the debt?"),
          ("H7","H4","What about overall growth?"),("H7","H5","Did paychecks keep up?"),("H7","H6","Do presidents even control this?"),
          ("H1","H5","Did wages keep up with those prices?"),("H1","H6","Do presidents control inflation?"),
          ("H2","H4","How did overall growth compare?"),("H2","H6","Do presidents control job growth?"),
          ("H3","H6","How much is Congress vs the president?"),("H4","H6","Do presidents control growth?"),
          ("H5","H1","How did inflation compare?")]
for h in hlinks:
    hl.append(list(h)); style_row(hl, hl.max_row, "iii")

order = ["README","Hubs","Hub_Scores","Hub_Facts","Facts","Sources","Tiers","Fact_Links","Hub_Links"]
wb._sheets = [wb[n] for n in order]
wb.save("fact_network_economy_hubs.xlsx")
print("ok")
