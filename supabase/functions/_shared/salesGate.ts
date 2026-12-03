// The server-side sales switch (pass_settings 'sales_open'). Closed unless the row reads exactly 'true':
// a missing row, a missing table or a failed read all mean "do not take money".
// The supabase-js client's generics are too deep to spell here; only from().select().eq().maybeSingle() is used.
// deno-lint-ignore no-explicit-any
type SettingsReader = any;

export async function salesOpen(admin: SettingsReader): Promise<boolean> {
  try {
    const { data, error } = await admin.from('pass_settings').select('value').eq('key', 'sales_open').maybeSingle();
    if (error) { console.error('sales gate: could not read pass_settings', error.message); return false; }
    return data?.value === 'true';
  } catch (e) {
    console.error('sales gate failed', String((e as Error)?.message ?? e).slice(0, 200));
    return false;
  }
}
