// Reads the sections of an issue written with the loop ticket form ("### Label" headings).

const HEADING = /^#{2,3}\s+(.+?)\s*$/;
const EMPTY = new Set(['', '_no response_']);

export const sections = (body) =>
  String(body ?? '')
    .split('\n')
    .reduce(
      (state, line) => {
        const heading = HEADING.exec(line);
        if (heading) return { current: heading[1].toLowerCase(), map: { ...state.map, [heading[1].toLowerCase()]: [] } };
        if (!state.current) return state;
        return { ...state, map: { ...state.map, [state.current]: [...state.map[state.current], line] } };
      },
      { current: null, map: {} },
    ).map;

export const section = (body, label) => {
  const text = (sections(body)[label.toLowerCase()] ?? []).join('\n').trim();
  return EMPTY.has(text.toLowerCase()) ? null : text;
};
