import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emailProblem, normalizeEmail, passwordProblem, safeNext, displayNameProblem } from './rules.ts';
import { hit, resetLimits } from '../server/auth/rateLimit.ts';
import { hashToken, newToken } from '../server/auth/tokens.ts';
import { hashPassword, verifyPassword } from '../server/auth/password.ts';

test('emails are compared case-insensitively and must look like emails', () => {
	assert.equal(normalizeEmail('  Matt@Example.COM '), 'matt@example.com');
	assert.equal(emailProblem('matt@example.com'), null);
	assert.ok(emailProblem('matt@example'));
	assert.ok(emailProblem('not an email'));
});

test('passwords need length, not symbols', () => {
	assert.ok(passwordProblem('short'));
	assert.equal(passwordProblem('correct horse battery'), null);
	assert.ok(passwordProblem('matt@example.com', 'matt@example.com'));
	assert.ok(displayNameProblem('M'));
});

test('redirects only go to our own pages', () => {
	assert.equal(safeNext('/q/some-question'), '/q/some-question');
	assert.equal(safeNext('//evil.com'), '/');
	assert.equal(safeNext('https://evil.com'), '/');
	assert.equal(safeNext('/\\evil.com'), '/');
	assert.equal(safeNext(null), '/');
});

test('rate limit allows max attempts, then asks to wait', () => {
	resetLimits();
	for (let i = 0; i < 3; i++) assert.equal(hit('k', 3, 1), 0);
	assert.ok(hit('k', 3, 1) > 0);
	assert.equal(hit('other', 3, 1), 0);
});

test('tokens are random and only their hash is stored', () => {
	const a = newToken();
	assert.notEqual(a, newToken());
	assert.equal(hashToken(a), hashToken(a));
	assert.notEqual(hashToken(a), a);
});

test('passwords are hashed with argon2id and verify correctly', async () => {
	const h = await hashPassword('correct horse battery');
	assert.ok(h.startsWith('$argon2id$'));
	assert.equal(await verifyPassword(h, 'correct horse battery'), true);
	assert.equal(await verifyPassword(h, 'wrong horse battery'), false);
	assert.equal(await verifyPassword('!', 'anything'), false);
});
