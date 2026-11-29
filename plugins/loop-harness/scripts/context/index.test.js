import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildIndex, writeIndex } from './index.mjs';

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'client-'));
  mkdirSync(join(dir, 'meetings'));
  writeFileSync(join(dir, 'brief.md'), '# Client brief | v2\n\nGoals...');
  writeFileSync(join(dir, 'meetings', 'kickoff.txt'), '\n\nKickoff notes, 12 nov\n');
  writeFileSync(join(dir, 'contract.pdf'), '%PDF-1.4');
  writeFileSync(join(dir, 'photo.png'), 'x');
  writeFileSync(join(dir, '~$lock.docx'), 'x');
  utimesSync(join(dir, 'brief.md'), new Date('2026-01-01'), new Date('2026-01-01'));
  return dir;
};

test('index lists allowed files with first line, newest first, skipping locks and other types', () => {
  const dir = folder();
  const entries = buildIndex([dir, '/does/not/exist'], ['md', 'txt', 'pdf', 'docx']);
  assert.deepEqual(entries.map((e) => e.relative).sort(), ['brief.md', 'contract.pdf', 'meetings/kickoff.txt']);
  assert.equal(entries.find((e) => e.relative === 'brief.md').title, 'Client brief | v2');
  assert.equal(entries.find((e) => e.relative === 'meetings/kickoff.txt').title, 'Kickoff notes, 12 nov');
  assert.equal(entries.at(-1).relative, 'brief.md');
});

test('rendered index is a markdown table outside the repository', () => {
  const dir = folder();
  const out = join(mkdtempSync(join(tmpdir(), 'home-')), 'context', 'repo', 'index.md');
  const result = writeIndex({ folders: [dir], extensions: ['md', 'txt'], out });
  assert.equal(result.files, 2);
  const text = readFileSync(out, 'utf8');
  assert.match(text, /\| Modified \| Type \| File \| First line \|/);
  assert.match(text, /Client brief \/ v2/);
});
