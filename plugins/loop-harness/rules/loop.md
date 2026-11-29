# Loop behaviour

The orchestrator owns the state machine. Agents work freely inside a step; transitions, limits and risk classification are code, never an agent decision.

## Pipeline

| Step | Owner | Output |
|---|---|---|
| 1. Ticket | GitHub issue `loop:ready` | context, acceptance criteria, definition of done, success criterion, out of scope |
| 1b. Analyst | agent, read-only | ready, or questions to the responsible person; definition of done and success for the planner |
| 2. Planner | agent | plan.md: approach, files to touch, risks, tests per criterion, HTML mockup if UI |
| 3. Plan gate | human if a trigger fires, else plan reviewer agent | approved plan, ADR if a trade-off was settled |
| 4. Builder | agent | TDD commits in its own worktree and branch |
| 5. Gates | deterministic | lint, tsc, tests, diff coverage, knip, gitleaks, semgrep, npm audit |
| 6. Reviewers | 3 agents, fresh context | code, spec and security verdicts |
| 7. Fix | builder agent | max 3 review/fix iterations |
| 8. Risk classifier | deterministic | low risk: merge to main; sensitive: PR + human reviewer + notification |
| 9. Deploy check | deterministic | Vercel and Railway status |
| 10. Done | orchestrator | issue `loop:done`, docs updated |
| 11. Release | release-please + human | release PR merged by the human, tag and GitHub Release |

## Agent outputs

Every agent ends its final message with exactly one fenced `json` block. The orchestrator reads only that block; prose before it is for humans.

| Agent | Block |
|---|---|
| backlog | `{ "tickets": [Draft], "gaps": ["<question>"] }`, Draft = title, context, acceptance, definitionOfDone, success, outOfScope, dependsOn, priority |
| analyst | `{ "ready": bool, "questions": ["<question>"], "definitionOfDone": ["<item>"], "success": "<criterion>" or null, "summary": "<text>" }` |
| planner | `{ "plan": "<path>", "files": ["<path>"], "mockup": "<path>" or null, "triggers": { "sensitive": bool, "coreBusiness": bool, "thirdParty": bool, "tradeOff": bool }, "questions": ["<question>"] }` |
| plan-reviewer | `{ "verdict": "approve" or "changes" or "escalate", "findings": [Finding], "adr": "<markdown>" or null }` |
| builder | `{ "status": "done" or "blocked", "commits": ["<sha>"], "docs": ["<path>"], "blocker": "<reason>" or null }` |
| code-reviewer, spec-reviewer, security-reviewer | `{ "verdict": "approve" or "changes", "findings": [Finding] }` |

`Finding` = `{ "severity": "blocker" or "major" or "minor", "file": "<path>", "line": number or null, "rule": "<rules file and section>", "message": "<what and how to fix>" }`

- Any `blocker` or `major` finding means `changes`. `minor` findings are reported, never block.
- A planner with `questions` stops the ticket: questions go to the issue, label `loop:question`.
- Agents never write an emoji, in prose or in JSON.

## Orchestrator

`scripts/loop.mjs`, commands `doctor`, `run`, `status`, `daemon` (skill `loop`). Every run starts with `doctor` and stops if the claude CLI, the gh login, the git remote or a rule pack is missing. One orchestrator per repository (lock file). Tickets interrupted by a crash are marked `loop:blocked` at the next start. Run state and logs live outside the repository in `~/.loop-harness/`.

## Quota guard (Claude Pro/Max subscription)

- The loop runs on the owner's subscription, not on the API. The quota is the hard limit, the dollar budget is only an estimate.
- Every agent run reads the `rate_limit_event` messages of Claude Code and stores the five-hour and weekly usage in `~/.loop-harness/usage.json`.
- Before every agent call: if a window is at or above `loop.quota.fiveHourStopAt` or `loop.quota.weeklyStopAt` (default 90 %), nothing starts.
- A ticket stopped by the quota is never blocked: it goes back to the queue (`loop:ready`, or `loop:plan-approved` if its plan was approved), its worktree is kept, the owner gets one notification, and the daemon waits for the window reset.
- `loop usage` shows the last known quota; `loop usage --probe` runs one tiny call to refresh it.

## Context sources

- Client work: the ticket is the context.
- Enterprise work: `context.folders` lists local folders holding the client material from start to end (for example a synced Drive folder). Each run indexes them into `~/.loop-harness/context/<repo>/index.md` (path, date, type, first line), outside the repository.
- Agents get the index path and read access to the folders, and open only the relevant files. The folders are read-only for every agent (guard hook). Client documents are never copied into the repository.

## Backlog breakdown

- `loop breakdown` runs the backlog agent on `docs/product.md` and the client context, and creates draft issues labelled `loop:draft`: context, acceptance criteria, definition of done, success criterion, out of scope, dependencies, ordered by value for users.
- Drafts are never built. The owner reviews them and relabels `loop:ready`.
- Gaps the sources do not answer become one `loop:question` issue mentioning the responsible person.

## Ticket source

- Default adapter: **GitHub Issues**. Status through labels: `loop:ready` → `loop:planning` → `loop:awaiting-plan` → `loop:plan-approved` → `loop:in-progress` → `loop:awaiting-review` → `loop:done` | `loop:blocked` | `loop:question`.
- The owner approves a plan posted on the issue by adding `loop:plan-approved`; the loop then builds it without replanning. A ticket deferred because it shares files with an active ticket also gets `loop:plan-approved`.
- Ticket template: context, acceptance criteria, out of scope.

## Triggers

- Ticket-driven, default: the orchestrator polls `loop:ready` issues every 5 minutes, oldest first (no webhook, the loop runs locally).
- Ticket-driven, optional: a self-hosted GitHub Actions runner on the owner's machine starts the loop on the `issues: labeled` event. Private repositories only.
- Claiming: the orchestrator swaps `loop:ready` for `loop:planning` before any work, so a ticket is never taken twice.
- Anyone with write access to the repository may trigger the loop; projects are private.
- Modes, combinable in `.loop/config.yml`: manual `loop run`, continuous daemon, time window.

## Parallelism

- Up to **3 tickets** at once, one git worktree each.
- Conflict guard: the planner lists the files it will touch; a ticket whose files overlap an active ticket waits in queue. Merge conflict anyway → one automatic rebase, else `loop:blocked` + notification.

## Ambiguity

- The loop never guesses product information. The analyst runs first: if the definition of done or the definition of success cannot be answered from the ticket, `docs/product.md` and the client context, it asks.
- Questions go to the issue, mentioning `notify.responsible` (the technician in charge; the owner by default), label `loop:question`, notification. The loop moves to the next ticket and resumes when the ticket is relabelled `loop:ready`.

## Plan gate: human validation (plan + static HTML mockup for UI)

Triggered when any of these is true:
- a sensitive zone is touched (core.md section 8);
- the planner found ≥ 2 viable approaches with real trade-offs (the human choice becomes an ADR);
- core business: issue labelled `core-business`, or plan touches `coreBusiness.paths` from `.loop/config.yml`;
- third-party integration (Stripe…): new third-party SDK, new API-key env var, inbound webhook, outbound call to a new domain.

Otherwise the plan reviewer decides alone.

## Review/fix

- **Max 3 iterations**, then `loop:blocked`, full report on the issue, notification.

## Notifications

- **GitHub review request** on every sensitive PR (native GitHub email).
- **ntfy.sh** push for urgent events: deploy failure, blocked, question, plan awaiting validation.
- **Gmail SMTP** (app password) for detailed recaps: plan, review report, links.

## Failed deploy (checked by CLI after every merge)

1. Immediate ntfy: "deploy failed, fix in progress".
2. Hotfix issue created with logs.
3. FULL loop on the hotfix, no shortcut.
4. One attempt, 30-minute timeout.
5. Fix OK → merge → deploy → notification "restored".
6. Fix KO → revert the original merge → notification. If the original merge touched a sensitive zone: no automatic revert, urgent notification, human decides.
7. A COE is written in `docs/coe/` in every case.
