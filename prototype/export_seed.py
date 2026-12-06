"""Convert the prototype spreadsheet into seed/prototype.json for scripts/seed.ts.

Run from the repo root:  python3 prototype/export_seed.py
Needs openpyxl (pip install openpyxl).

What it changes on the way:
- The spreadsheet's 10 source categories map onto the 4 tiers (docs/schema.md).
- "Upstream" codes that name a data series or report become datasets; codes naming one
  expert's comment are dropped (they only ever back one statement).
- Fit is left empty: the spreadsheet's fit values were draft guesses, and empty honestly
  means "not checked yet".
- "As of" values that are only a year are left empty, since a date would claim more precision.
"""
import json
import re
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
wb = openpyxl.load_workbook(ROOT / 'prototype' / 'fact_network_economy_hubs.xlsx')


def rows(sheet):
    values = list(wb[sheet].iter_rows(values_only=True))
    header = values[0]
    return [dict(zip(header, r)) for r in values[1:] if r[0]]


TIERS = {
    'Primary official data': 'primary',
    'Nonpartisan research org': 'secondary',
    'Professional fact-checker': 'secondary',
    'Expert in field / university research': 'secondary',
    'News with editorial standards': 'secondary',
    'Encyclopedia / tertiary': 'secondary',
    'Government communications (political)': 'secondary',
    'Advocacy / partisan org': 'secondary',
    'Opinion column, major outlet': 'commentary',
    'Unvetted site / blog / aggregator': 'commentary',
}

DATASETS = {
    'BLS-CPI': {'name': 'BLS CPI-U, all items', 'publisher': 'Bureau of Labor Statistics', 'url': 'https://www.bls.gov/cpi/'},
    'BLS-CES': {'name': 'BLS Current Employment Statistics (payrolls)', 'publisher': 'Bureau of Labor Statistics', 'url': 'https://www.bls.gov/ces/'},
    'BLS-RealEarnings': {'name': 'BLS Real Earnings', 'publisher': 'Bureau of Labor Statistics', 'url': None},
    'BEA-GDP': {'name': 'BEA real GDP', 'publisher': 'Bureau of Economic Analysis', 'url': None},
    'Treasury-Debt': {'name': 'U.S. Treasury federal debt', 'publisher': 'U.S. Treasury', 'url': None},
    'CBO-Projection': {'name': 'CBO budget projections', 'publisher': 'Congressional Budget Office', 'url': None},
    'CRFB-2024': {'name': 'CRFB, Trump and Biden: The National Debt (2024)', 'publisher': 'Committee for a Responsible Federal Budget', 'url': None},
    'AER-BlinderWatson': {'name': 'Blinder and Watson, American Economic Review (2016)', 'publisher': 'American Economic Association', 'url': None},
}

# Status changes recorded in the prototype, with the reasons and the statement each conflicts with.
STATUS = {
    'F04': ('disputed', 'Conflicts with the 21.5% figure for the same period.', 'F02'),
    'F30': ('disputed', 'Conflicts with the 1.4% figure for the same year; likely a different measure.', 'F28'),
    'F10': ('provisional', 'Reported before BLS benchmark revisions.', None),
    'F31': ('provisional', 'Early figure, likely to be revised.', None),
}

# A few "measured how" values, enough to show the badge working.
MEASURES = {
    'F01': ('CPI-U, all items', '2017-01-01', '2021-01-31'),
    'F02': ('CPI-U, all items', '2021-01-01', '2025-01-31'),
    'F04': ('CPI-U, all items', '2021-01-01', '2025-01-31'),
}


def as_of(value):
    s = str(value or '')
    if re.fullmatch(r'\d{4}-\d{2}-\d{2}', s):
        return s
    if re.fullmatch(r'\d{4}-\d{2}', s):
        return s + '-01'
    return None  # year-only or empty


def slugify(text, limit=80):
    slug = re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')
    if len(slug) > limit:
        slug = slug[:limit].rsplit('-', 1)[0]  # cut at a word boundary
    return slug


sources = [
    {'key': r['source_id'], 'url': r['URL'], 'title': r['Title'], 'publisher': r['Publisher'], 'tier': TIERS[r['Tier']]}
    for r in rows('Sources')
]

statements = []
for r in rows('Facts'):
    up = r['Upstream data']
    status = STATUS.get(r['fact_id'])
    measure = MEASURES.get(r['fact_id'])
    statements.append({
        'key': r['fact_id'],
        'text': r['Fact'],
        'asOf': as_of(r['As of']),
        'measure': {'series': measure[0], 'start': measure[1], 'end': measure[2]} if measure else None,
        'sources': [{'source': r['source_id'], 'dataset': up if up in DATASETS else None}],
        'status': {'to': status[0], 'reason': status[1], 'related': status[2], 'knownSince': '2026-11-04'} if status else None,
    })

hubs = [
    {'key': r['hub_id'], 'slug': slugify(r['Hub']), 'text': r['Hub'], 'kind': 'claim' if r['Type'] == 'statement' else 'question'}
    for r in rows('Hubs')
]

placements = [
    {'hub': r['hub_id'], 'statement': r['fact_id'], 'topic': r['Topic'], 'relation': r['Relation'].lower(), 'relevance': float(r['Relevance'])}
    for r in rows('Hub_Facts')
]

links = [
    {'statement': r['from_fact (supported)'], 'supporter': r['to_fact (supporter)'], 'kind': 'restates'}
    for r in rows('Fact_Links')
]

related = [{'from': r['from_hub'], 'to': r['to_hub'], 'prompt': r['Prompt shown to reader']} for r in rows('Hub_Links')]

used = {s['sources'][0]['dataset'] for s in statements} - {None}
seed = {
    'note': 'Generated by prototype/export_seed.py from the prototype spreadsheet. Sample content: figures were gathered Nov 2026 and have not been checked.',
    'datasets': [{'key': k, **v} for k, v in DATASETS.items() if k in used],
    'sources': sources,
    'statements': statements,
    'hubs': hubs,
    'placements': placements,
    'links': links,
    'related': related,
}

out = ROOT / 'seed' / 'prototype.json'
out.parent.mkdir(exist_ok=True)
out.write_text(json.dumps(seed, indent=1, ensure_ascii=False) + '\n')
print(f"wrote {out.relative_to(ROOT)}: " + ', '.join(f'{len(v)} {k}' for k, v in seed.items() if isinstance(v, list)))
