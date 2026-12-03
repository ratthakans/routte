const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Deep merge: `over` wins; arrays and strings are replaced, objects are merged key by key. */
export const merge = (base: unknown, over: unknown): unknown => {
  if (!isObj(base) || !isObj(over)) return over ?? base;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = merge(base[k], v);
  return out;
};
