/**
 * Read every row of a query, page by page.
 *
 * PostgREST caps a response at max_rows (1000 on Supabase) no matter what
 * .limit() asks for, so `.select('*')` or `.limit(10000)` silently stops at
 * row 1000 and every count, chart and list built on it is quietly wrong. This
 * walks the result with .range() until a page comes back short.
 *
 * `build` must return a FRESH query each call (a builder can only be awaited
 * once) and should carry a deterministic .order() — without one, Postgres may
 * hand back overlapping or missing rows between pages.
 *
 * For a number, not rows, use `{ count: 'exact', head: true }` instead.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchAll<T = any>(
  // A Supabase query builder; its generics don't survive being passed around.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  build: () => any,
  { pageSize = 1000, maxRows = 200_000 }: { pageSize?: number; maxRows?: number } = {},
): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = [];
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await build().range(from, from + pageSize - 1);
    if (error) return { data: rows, error };
    const page = (data || []) as T[];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return { data: rows, error: null };
}
