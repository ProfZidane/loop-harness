---
name: loop-init
description: Set up a project for the loop-harness autonomous loop, existing or brand new. On an empty repository it runs the full start - product definition, stack choice, scaffold, backlog. Use when the user asks to init, install, start or set up loop-harness or the loop on a project.
---

# loop-init

Sets up a project so the loop can run on it. File writes to `.loop/` are done by a deterministic script; your job is to detect, ask what cannot be detected, and delegate building to the loop agents.

Script: `node "${CLAUDE_PLUGIN_ROOT}/scripts/loop-init.mjs" <detect|check|apply|configure> <projectDir>`

Never write an emoji in anything you produce here. Keep every text short, plain, in English, except UI-facing values.

## 1. Detect

Run `detect .`. It returns `greenfield`, `languages`, `stacks`, `hasTests`, `hasCi`, `hasLoopConfig`.
- `greenfield: true` (no code yet): follow **New project**.
- Otherwise: follow **Existing project**.

## New project

Product first, then stack, then scaffold, then backlog. The owner decides at each gate.

1. **Repository.** If there is no git repository, `git init -b main`. If there is no `origin`, ask the owner for the name and visibility, then `gh repo create <name> --private --source .` (only after the owner confirms). First commit on `main`: a README with the project name, message `chore(repo): initial commit`, push. Then create `chore/loop-init`.

2. **Context.** Ask once: is there a folder with the client material (brief, meeting notes, decisions), for example a synced Drive folder? Keep its absolute path for step 7.

3. **Product.** Copy `${CLAUDE_PLUGIN_ROOT}/templates/docs/product.md` to `docs/product.md` and fill it: from the client folder when there is one (show the owner the gaps), otherwise by interviewing the owner in at most two AskUserQuestion calls. Vision, users and expectations, scope and out of scope, constraints, definition of done, definition of success with measurable targets. Never invent a target: write `To define with the owner`.

4. **Stack.** Delegate to the `loop-harness:architect` agent. Give it `docs/product.md`, the client folder path if any, and the list of available rule packs (the file names under `${CLAUDE_PLUGIN_ROOT}/rules/languages/` and `${CLAUDE_PLUGIN_ROOT}/rules/stacks/`).
   - If it returns questions, ask the owner, then run it again.
   - Show the options as a short table (stack, layout, deploy, pros, cons, missing packs) and let the owner choose in one AskUserQuestion call, recommended option first. The stack is always the owner's decision.
   - If the chosen option has missing packs: stop. Say "No rule pack, no autonomy", point to the matching `rule-pack` issue in the loop-harness repository, and offer to run the pack interview now.

5. **Architecture docs.** Write `docs/adr/0001-stack.md` from the architect's ADR (status accepted, the owner's choice). Save the `c1` and `c2` specs as `docs/assets/c1-context.json` and `docs/assets/c2-containers.json`, render them with `node "${CLAUDE_PLUGIN_ROOT}/scripts/docs/diagram.mjs" <spec> <svg>`, and write `docs/architecture.md` following the `docs-writer` skill.

6. **Apply.** Run `apply . --languages <a,b> --stacks <x,y>` with the chosen stack (see Existing project, step 4, for what it writes). In a monorepo, the scaffold replaces the root `eslint.config.js` with one per app.

7. **Configure.** Fill `.loop/config.yml` with `configure` (see Existing project, step 5), including `context.folders` from step 2.

8. **Scaffold.** Delegate to the `loop-harness:builder` agent in scaffold mode: "Scaffold the project from ADR 0001 and the Scaffold sections of every pack in .loop/rules: structure, configuration, one health route end to end with its tests, lint presets, scripts. No feature beyond that." Then install the `devDependencies` returned by `apply`, run every command of `commands` in `.loop/config.yml`, and send failures back to the builder until all gates are green. Set the `commands` values to the scripts the scaffold created.

9. **Pull request.** Commit with `chore(loop): scaffold project and set up loop-harness`, push, open a pull request with the ADR and the C2 diagram in the description. It is sensitive: request the owner as reviewer, never merge it yourself.

10. **Next.** Tell the owner the two GitHub settings (see Existing project, step 9), and that after merging, `/loop-harness:loop` then `breakdown` drafts the backlog from `docs/product.md` (`loop:draft` issues to validate).

## Existing project

1. **Branch.** Create `chore/loop-init` from an up-to-date `main`. Stop if the working tree is dirty.

2. **Confirm the stack** in one AskUserQuestion call. Show what was detected and let the owner correct it. No stack is imposed (rules/core.md, section 1).

3. **Rule packs.** Every language and stack needs a pack. If one is missing, stop: "No rule pack, no autonomy". Offer the pack interview, or point to the matching `rule-pack` issue.

4. **Apply.** Run `apply . --languages <a,b> --stacks <x,y>`. It is idempotent:
   - managed files, refreshed on every run: `.loop/rules/`, `.loop/gates/`, `.githooks/`, the loop-harness block in `CLAUDE.md`, the attribution and deny rules in `.claude/settings.json`;
   - seeded files, created only if absent: `.loop/config.yml`, GitHub templates and workflows, release-please files, docs skeleton including `docs/product.md`;
   - `git config core.hooksPath .githooks`;
   - TypeScript and JavaScript: ESLint presets copied into `.loop/eslint/`, `eslint.config.js` seeded if absent. Nothing comes from npm except the ESLint plugins.
   Install the returned `devDependencies` (`npm i -D ...`). If the project already has an ESLint config, do not overwrite it: show the seeded one and let the owner choose. Report the file list as a short table.

5. **Configure.** Never edit `.loop/config.yml` with Edit or Write (the guard hook blocks it). One `--set` per value:
   `configure . --set ui.language=fr --set tests.criticalPaths=[login, checkout] --set commands.lint="npm run lint"`
   - `commands`: from the project itself (`package.json` scripts, `pyproject.toml`, Makefile). Leave a command empty rather than invent one.
   - Ask the owner, in at most two AskUserQuestion calls, what the code cannot tell: UI language and multilingual, critical user paths, core business paths, client context folder, auth transport, deploy checks, GitHub login for reviews, responsible person for product questions, ntfy topic, recap email, release strategy, mobile minimum supported version.
   - Secrets never go in the file: only the names of the environment variables that hold them.

6. **Product.** Fill `docs/product.md` as in New project, step 3.

7. **Tests.** If `hasTests` is false, open one issue: `test(bootstrap): cover critical paths`, label `loop:ready`, one acceptance criterion per critical path, definition of done (each critical path covered and run in CI), success criterion (a regression on a critical path fails CI).

8. **Check and pull request.** Run `check .` (no missing pack). Commit with `chore(loop): set up loop-harness`, push, open a pull request, request the owner as reviewer, never merge it yourself.

9. **GitHub settings** for the owner:
   - branch protection on `main` requiring `gates / quality`, `gates / security`, `gates / conventions`;
   - Settings > Actions > General: allow GitHub Actions to create and approve pull requests (release-please).
