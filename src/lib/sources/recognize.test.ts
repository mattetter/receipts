import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recognize } from './recognize.ts';

test('known official, research and news sites', () => {
	assert.equal(recognize('https://www.bls.gov/cpi/')?.tier, 'primary');
	assert.equal(recognize('https://www.bls.gov/cpi/')?.publisher, 'Bureau of Labor Statistics');
	assert.equal(recognize('https://data.bls.gov/x')?.tier, 'primary');
	assert.equal(recognize('https://doi.org/10.1257/aer.20140913')?.tier, 'peer_reviewed');
	assert.equal(recognize('https://pubmed.ncbi.nlm.nih.gov/123/')?.tier, 'peer_reviewed');
	assert.equal(recognize('https://apnews.com/article/x')?.tier, 'secondary');
	assert.equal(recognize('https://www.ssa.gov/oact/')?.tier, 'primary');
	assert.equal(recognize('https://www.example.gov/report')?.tier, 'primary');
});

test('opinion sections of news sites count as opinion', () => {
	assert.equal(recognize('https://www.nytimes.com/2025/01/01/opinion/x.html')?.tier, 'commentary');
	assert.equal(recognize('https://www.wsj.com/opinion/x')?.tier, 'commentary');
	assert.equal(recognize('https://www.foxnews.com/opinion/x')?.tier, 'commentary');
	assert.equal(recognize('https://www.foxnews.com/politics/x')?.tier, 'secondary');
	assert.equal(recognize('https://www.washingtonpost.com/opinions/2025/x/')?.tier, 'commentary');
});

test('unknown sites get the lowest type; lookalike hosts do not match', () => {
	const r = recognize('https://someblog.example.com/post#comments')!;
	assert.equal(r.tier, 'commentary');
	assert.equal(r.known, false);
	assert.equal(r.url, 'https://someblog.example.com/post');
	assert.equal(recognize('https://notbls.gov.evil.com/x')?.tier, 'commentary');
	assert.equal(recognize('https://fakebls.gov/x')?.tier, 'primary'); // still .gov, which only the government can register
});

test('rejects things that are not web links', () => {
	assert.equal(recognize('not a link'), null);
	assert.equal(recognize('javascript:alert(1)'), null);
	assert.equal(recognize('ftp://x.com/a'), null);
});
