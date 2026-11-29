// Builds an index of the client context folders (for example a synced Drive folder).
// The index lives outside the repository; agents read it, then open only the relevant files, read-only.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative } from 'node:path';

const TEXT_TYPES = new Set(['md', 'txt', 'csv', 'json', 'eml']);
const SKIPPED = new Set(['.git', 'node_modules', '.DS_Store']);
const TITLE_LENGTH = 90;
const HEAD_BYTES = 4096;
const MAX_FILES = 2000;

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !SKIPPED.has(entry.name) && !entry.name.startsWith('~$'))
    .flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));

const titleOf = (path, type) => {
  if (!TEXT_TYPES.has(type)) return '';
  const head = readFileSync(path, 'utf8').slice(0, HEAD_BYTES);
  const line = head.split('\n').map((l) => l.replace(/^#+\s*|^subject:\s*/i, '').trim()).find((l) => l.length > 0) ?? '';
  return line.slice(0, TITLE_LENGTH);
};

export const buildIndex = (folders, extensions) =>
  folders
    .filter((folder) => existsSync(folder))
    .flatMap((folder) => walk(folder).map((path) => ({ folder, path })))
    .map(({ folder, path }) => ({ folder, path, type: extname(path).slice(1).toLowerCase() }))
    .filter(({ type }) => extensions.includes(type))
    .slice(0, MAX_FILES)
    .map(({ folder, path, type }) => {
      const stats = statSync(path);
      return { path, relative: relative(folder, path), type, modified: stats.mtime.toISOString().slice(0, 10), size: stats.size, title: titleOf(path, type) };
    })
    .sort((a, b) => b.modified.localeCompare(a.modified) || a.path.localeCompare(b.path));

const cell = (text) => String(text).replace(/\|/g, '/').replace(/\n/g, ' ');

export const renderIndex = (entries, folders) => [
  '# Context index',
  '',
  `Folders (read-only): ${folders.join(', ') || 'none'}. Files: ${String(entries.length)}. Newest first.`,
  '',
  '| Modified | Type | File | First line |',
  '|---|---|---|---|',
  ...entries.map((e) => `| ${e.modified} | ${e.type} | ${cell(e.path)} | ${cell(e.title)} |`),
  '',
].join('\n');

export const writeIndex = ({ folders, extensions, out }) => {
  const entries = buildIndex(folders, extensions);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, renderIndex(entries, folders));
  return { out, files: entries.length };
};
