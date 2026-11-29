// Turns the backlog agent output into draft issues (label loop:draft). The owner relabels them loop:ready.

const TITLE = /^[a-z]+\([a-z0-9-]+\)!?: [a-z0-9].*[^.]$/;
const MAX_TITLE = 72;

export const normalizeTitle = (title) => {
  if (TITLE.test(title) && title.length <= MAX_TITLE) return title;
  const description = String(title).toLowerCase().replace(/^[a-z]+(\([^)]*\))?!?:\s*/, '').replace(/[^a-z0-9 -]/g, '').replace(/\s+/g, ' ').trim();
  return `feat(product): ${description}`.slice(0, MAX_TITLE).trim();
};

const list = (items) => (items?.length ? items.map((item) => `- ${item}`).join('\n') : '_No response_');

export const issueBody = (ticket, numbers) => {
  const deps = (ticket.dependsOn ?? []).map((title) => (numbers[title] ? `#${numbers[title]}` : title));
  return [
    'Draft written by the loop from docs/product.md. Review it, then relabel loop:ready.', '',
    '### Context', '', ticket.context, '',
    '### Acceptance criteria', '', list(ticket.acceptance), '',
    '### Definition of done', '', list(ticket.definitionOfDone), '',
    '### Success criterion', '', ticket.success || '_No response_', '',
    '### Out of scope', '', ticket.outOfScope || '_No response_', '',
    '### Depends on', '', list(deps),
  ].join('\n');
};

const byPriority = (a, b) => (a.priority ?? Number.MAX_SAFE_INTEGER) - (b.priority ?? Number.MAX_SAFE_INTEGER);

// Creates drafts in priority order so earlier tickets can be referenced by number.
export const createDrafts = ({ gh, tickets, maxTickets }) =>
  [...tickets].sort(byPriority).slice(0, maxTickets).reduce((state, ticket) => {
    const title = normalizeTitle(ticket.title);
    const number = gh.createIssue({ title, body: issueBody(ticket, state.numbers), labels: ['loop:draft'] });
    return { numbers: { ...state.numbers, [ticket.title]: number }, created: [...state.created, { number, title }] };
  }, { numbers: {}, created: [] }).created;

export const gapsIssue = ({ gh, gaps, responsible }) =>
  gaps.length === 0 ? null : gh.createIssue({
    title: 'docs(product): answer open product questions',
    body: `${responsible ? `@${responsible} ` : ''}The backlog breakdown found gaps the sources do not answer:\n\n${list(gaps)}\n\nAnswer here or update docs/product.md, then run the breakdown again.`,
    labels: ['loop:question'],
  });

export const breakdown = async (deps) => {
  const quota = deps.quota.check();
  if (quota.pause) return { skipped: 'quota', ...quota };
  const prompt = [
    'Break docs/product.md into draft tickets.',
    deps.contextIndex ? `Client context index: ${deps.contextIndex}. Read-only.` : '',
    `Open issues (do not duplicate):\n${deps.gh.listOpenTitles().join('\n') || 'none'}`,
    `Maximum tickets: ${deps.settings.backlogMaxTickets}.`,
  ].filter(Boolean).join('\n\n');
  const result = await deps.runAgent({ agent: 'backlog', prompt, cwd: deps.repoDir, settings: deps.settings.agent });
  deps.quota.record(result.usage ?? []);
  if (!result.ok) return { ok: false, error: result.error };
  const created = createDrafts({ gh: deps.gh, tickets: result.output.tickets, maxTickets: deps.settings.backlogMaxTickets });
  return { ok: true, created, gapsIssue: gapsIssue({ gh: deps.gh, gaps: result.output.gaps, responsible: deps.settings.responsible }) };
};
