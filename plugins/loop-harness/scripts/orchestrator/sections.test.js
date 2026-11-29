import { test } from 'node:test';
import assert from 'node:assert/strict';
import { section } from './sections.js';
import { prBody } from './prompts.js';

const body = ['### Context', '', 'Sellers return stock.', '', '### Definition of done', '', '- Works on mobile', '',
  '### Success criterion', '', 'Return recorded in under 30 seconds', '', '### Out of scope', '', '_No response_'].join('\n');

test('reads issue form sections and ignores empty answers', () => {
  assert.equal(section(body, 'Definition of done'), '- Works on mobile');
  assert.equal(section(body, 'success criterion'), 'Return recorded in under 30 seconds');
  assert.equal(section(body, 'Out of scope'), null);
  assert.equal(section(body, 'Missing'), null);
  assert.equal(section(undefined, 'Context'), null);
});

test('pull request body records definition of done and success criterion', () => {
  const text = prBody({ issue: { number: 3, body }, gate: { risk: 'low', reasons: [] }, reviews: [] });
  assert.match(text, /Closes #3/);
  assert.match(text, /Definition of done:\n- Works on mobile/);
  assert.match(text, /Success criterion: Return recorded in under 30 seconds/);
  assert.match(prBody({ issue: { number: 4, body: '' }, gate: { risk: 'low', reasons: [] }, reviews: [] }), /not stated in the ticket/);
});
