import {normalizePath, setBounded} from './util';

export type PathSegments = (string | number)[];
export type Name = string | PathSegments;
export type Path = {
  value: PathSegments;
  key: string;
  /** Every strict ancestor key of `key`, nearest first ('["a",0,"b"]'
   * → '["a",0]', '["a"]') — precomputed so the ancestor-fallback read
   * (`getValueByPath` under a wholesale branch write) never
   * re-serializes prefixes. */
  ancestors: string[];
};

export default function create(name: Name): Path {
  const value = normalizePath(name);
  const key = JSON.stringify(value);
  const ancestors: string[] = [];
  for (let i = value.length - 1; i > 0; i--) {
    ancestors.push(JSON.stringify(value.slice(0, i)));
  }
  return {value, key, ancestors};
}

/** Cache parsed segments per key: the dirty walks and the values merge
 * re-parse the same Map keys on every pass, so parsing happens once per
 * key shape instead of once per pass. FIFO-bounded like pathCache (see
 * setBounded). Results are handed out by reference — treat as read-only. */
const segmentsCache = new Map<string, PathSegments>();

/** Parse a path key (the JSON form {@link create} produces) back into
 * segments. */
export function segmentsFromKey(key: string): PathSegments {
  const cached = segmentsCache.get(key);
  if (cached) return cached;
  const segments = JSON.parse(key) as PathSegments;
  setBounded(segmentsCache, key, segments);
  return segments;
}

/** The stem every strict descendant key of `key` starts with: the JSON
 * key minus its closing ']' plus a ',' — the mandatory comma keeps
 * sibling lookalike keys ('["tagsX"]' vs '["tags"]') from matching.
 * Single definition for the prefix scans: values pruning, live-branch
 * lookups, dirty-baseline pruning, subscription routing and the
 * mounted-descendant search. */
export function descendantStem(key: string): string {
  return `${key.slice(0, -1)},`;
}

/** Is `ancestor` a strict ancestor of `key`? Both are JSON-stringified
 * segment arrays, so an ancestor is a prefix ending exactly at a ','
 * boundary (the same rule {@link descendantStem} encodes). Zero-
 * allocation: `onPathEvent` runs this once per subscriber per emission,
 * so building a stem string there would allocate on every keystroke for
 * every field on the page. */
export function isAncestorKey(ancestor: string, key: string): boolean {
  const cut = ancestor.length - 1; // strip the closing ']'
  if (key.length <= cut || key.charCodeAt(cut) !== 44) return false; // ','
  for (let i = 0; i < cut; i++) {
    if (key.charCodeAt(i) !== ancestor.charCodeAt(i)) return false;
  }
  return true;
}
