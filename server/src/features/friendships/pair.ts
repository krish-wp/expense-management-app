/** Canonical ordered pair so (A,B) and (B,A) share one unique row. */
export function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}
