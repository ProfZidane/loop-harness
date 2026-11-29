import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breakdown, createDrafts, issueBody, normalizeTitle } from './backlog.js';
import { section } from './sections.js';
import { validateCommitMessage } from '../gates/src/check-commit.js';

const tickets = [
  { title: 'feat(returns): record a stock return', context: 'Sellers come back with stock (brief.md).', acceptance: ['Return updates stock'], definitionOfDone: ['Works on mobile'], success: 'Return in under 30 s', outOfScope: 'Refunds', dependsOn: ['feat(missions): open a mission'], priority: 2 },
  { title: 'Open a Mission!', context: 'A mission starts the day.', acceptance: ['Mission opens'], definitionOfDone: [], success: null, outOfScope: null, dependsOn: [], priority: 1 },
];

const fakeGh = (calls) => ({
  createIssue: (spec) => { calls.push(spec); return 100 + calls.length; },
  listOpenTitles: () => ['#3 feat(auth): login'],
});

test('titles are normalized to the commit format', () => {
  assert.equal(normalizeTitle('feat(returns): record a stock return'), 'feat(returns): record a stock return');
  assert.equal(normalizeTitle('Open a Mission!'), 'feat(product): open a mission');
  assert.deepEqual(validateCommitMessage(normalizeTitle(`fix: ${'x'.repeat(100)}`)), []);
});

test('draft body uses the ticket form sections', () => {
  const body = issueBody(tickets[0], { 'feat(missions): open a mission': 101 });
  assert.equal(section(body, 'Definition of done'), '- Works on mobile');
  assert.equal(section(body, 'Success criterion'), 'Return in under 30 s');
  assert.equal(section(body, 'Depends on'), '- #101');
  assert.equal(section(issueBody(tickets[1], {}), 'Success criterion'), null);
});

test('drafts are created in priority order, labelled loop:draft, capped', () => {
  const calls = [];
  const created = createDrafts({ gh: fakeGh(calls), tickets, maxTickets: 5 });
  assert.deepEqual(created.map((c) => c.title), ['feat(product): open a mission', 'feat(returns): record a stock return']);
  assert.ok(calls.every((c) => c.labels.length === 1 && c.labels[0] === 'loop:draft'));
  assert.equal(createDrafts({ gh: fakeGh([]), tickets, maxTickets: 1 }).length, 1);
});

test('breakdown: drafts plus one question issue for the gaps, quota respected', async () => {
  const calls = [];
  const deps = {
    repoDir: '/repo',
    settings: { agent: {}, backlogMaxTickets: 20, responsible: 'ProfZidane' },
    gh: fakeGh(calls),
    quota: { check: () => ({ pause: false }), record: () => ({ pause: false }) },
    runAgent: async ({ agent, prompt }) => {
      assert.equal(agent, 'backlog');
      assert.ok(prompt.includes('#3 feat(auth): login'));
      return { ok: true, output: { tickets, gaps: ['Who validates a return?'] }, cost: 1, usage: [] };
    },
  };
  const result = await breakdown(deps);
  assert.equal(result.created.length, 2);
  const question = calls.at(-1);
  assert.deepEqual(question.labels, ['loop:question']);
  assert.ok(question.body.startsWith('@ProfZidane ') && question.body.includes('Who validates a return?'));
  const paused = await breakdown({ ...deps, quota: { check: () => ({ pause: true, reason: 'five_hour at 92%' }) } });
  assert.equal(paused.skipped, 'quota');
});
