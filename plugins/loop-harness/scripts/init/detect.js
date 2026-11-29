import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const SKIPPED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.venv', 'venv', '.dart_tool', 'coverage']);
const TEST_FILE = /(\.(test|spec)\.[cm]?[jt]sx?$)|(^test_.*\.py$)|(_test\.(py|dart)$)/;

const NPM_STACKS = {
  '@angular/core': 'angular',
  express: 'express',
  vue: 'vue',
  mongoose: 'mongo',
  mongodb: 'mongo',
  pg: 'postgres',
  '@prisma/client': 'postgres',
  '@ionic/angular': 'ionic',
  '@capacitor/core': 'ionic',
};

const PYTHON_STACKS = { fastapi: 'fastapi', psycopg: 'postgres', asyncpg: 'postgres', pymongo: 'mongo', motor: 'mongo' };

const readText = (dir, file) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), 'utf8') : '');

const packageDeps = (pkg) => Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });

// Workspace globs of the form "apps/*" are expanded one level deep.
const workspaceDirs = (dir, pkg) =>
  (Array.isArray(pkg.workspaces) ? pkg.workspaces : pkg.workspaces?.packages ?? [])
    .filter((glob) => glob.endsWith('/*') && existsSync(join(dir, glob.slice(0, -2))))
    .flatMap((glob) => readdirSync(join(dir, glob.slice(0, -2)), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(glob.slice(0, -2), entry.name)));

const npmDependencies = (dir) => {
  const text = readText(dir, 'package.json');
  if (!text) return [];
  const pkg = JSON.parse(text);
  const nested = workspaceDirs(dir, pkg)
    .map((workspace) => readText(dir, join(workspace, 'package.json')))
    .filter(Boolean)
    .flatMap((child) => packageDeps(JSON.parse(child)));
  return [...new Set([...packageDeps(pkg), ...nested])];
};

const pythonText = (dir) => ['pyproject.toml', 'requirements.txt'].map((file) => readText(dir, file)).join('\n');

const detectLanguages = (dir, deps) => {
  const hasTsconfig = existsSync(join(dir, 'tsconfig.json'));
  const checks = {
    typescript: () => hasTsconfig || deps.includes('typescript'),
    javascript: () => deps.length > 0 && !deps.includes('typescript') && !hasTsconfig,
    python: () => pythonText(dir).trim().length > 0,
    dart: () => existsSync(join(dir, 'pubspec.yaml')),
  };
  return Object.keys(checks).filter((language) => checks[language]());
};

const detectStacks = (dir, deps) => {
  const fromNpm = deps.filter((dep) => dep in NPM_STACKS).map((dep) => NPM_STACKS[dep]);
  const python = pythonText(dir).toLowerCase();
  const fromPython = Object.keys(PYTHON_STACKS).filter((pkg) => python.includes(pkg)).map((pkg) => PYTHON_STACKS[pkg]);
  const fromDart = readText(dir, 'pubspec.yaml').includes('flutter') ? ['flutter'] : [];
  return [...new Set([...fromNpm, ...fromPython, ...fromDart])].sort();
};

const hasTests = (dir) =>
  readdirSync(dir, { withFileTypes: true }).some((entry) =>
    entry.isDirectory()
      ? !SKIPPED_DIRS.has(entry.name) && hasTests(join(dir, entry.name))
      : TEST_FILE.test(entry.name),
  );

const PROJECT_FILES = ['package.json', 'pyproject.toml', 'requirements.txt', 'pubspec.yaml', 'go.mod', 'src', 'apps'];

export const detect = (dir) => {
  const deps = npmDependencies(dir);
  return {
    greenfield: !PROJECT_FILES.some((file) => existsSync(join(dir, file))),
    languages: detectLanguages(dir, deps),
    stacks: detectStacks(dir, deps),
    hasTests: hasTests(dir),
    hasCi: existsSync(join(dir, '.github', 'workflows')),
    hasLoopConfig: existsSync(join(dir, '.loop', 'config.yml')),
  };
};
