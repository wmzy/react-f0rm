import {normalizePath} from './util';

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

/** FIFO bound for the segments cache — a backstop for dynamic keys;
 * eviction only costs a re-parse, never behavior (the same contract as
 * normalizePath's cache). */
const SEGMENTS_CACHE_LIMIT = 1e4;

/** Cache parsed segments per key: the dirty walks and the values merge
 * re-parse the same Map keys on every pass, so parsing happens once per
 * key shape instead of once per pass. Results are handed out by
 * reference — treat as read-only. */
const segmentsCache = new Map<string, PathSegments>();

/** Parse a path key (the JSON form {@link create} produces) back into
 * segments. */
export function segmentsFromKey(key: string): PathSegments {
  const cached = segmentsCache.get(key);
  if (cached) return cached;
  const segments = JSON.parse(key) as PathSegments;
  if (segmentsCache.size >= SEGMENTS_CACHE_LIMIT) {
    segmentsCache.delete(segmentsCache.keys().next().value!);
  }
  segmentsCache.set(key, segments);
  return segments;
}

/** Is `ancestor` a strict ancestor of `key`? Both are JSON-stringified
 * segment arrays, so an ancestor is a prefix ending exactly at a ','
 * boundary — the mandatory comma keeps sibling lookalikes ('["tagsX"]'
 * vs '["tags"]') from matching. Zero-allocation: `onPathEvent` runs this
 * once per subscriber per emission, so building a stem string there
 * would allocate on every keystroke for every field on the page. */
export function isAncestorKey(ancestor: string, key: string): boolean {
  const cut = ancestor.length - 1; // strip the closing ']'
  if (key.length <= cut || key.charCodeAt(cut) !== 44) return false; // ','
  for (let i = 0; i < cut; i++) {
    if (key.charCodeAt(i) !== ancestor.charCodeAt(i)) return false;
  }
  return true;
}
