// Run: npx deno@2.5.6 test --no-lock supabase/functions/_shared/salesGate.test.ts
import { salesOpen } from './salesGate.ts';

const client = (result: { data: { value?: string } | null; error: { message: string } | null } | Error) => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)) }) }) }),
});
const is = async (want: boolean, r: Parameters<typeof client>[0], msg: string) => {
  const got = await salesOpen(client(r));
  if (got !== want) throw new Error(`${msg}: expected ${want}, got ${got}`);
};

Deno.test('open only when the row reads exactly true', async () => {
  await is(true, { data: { value: 'true' }, error: null }, 'true row');
  await is(false, { data: { value: 'false' }, error: null }, 'false row');
  await is(false, { data: { value: 'TRUE' }, error: null }, 'wrong case');
});

Deno.test('closed when the row is missing or the read fails', async () => {
  await is(false, { data: null, error: null }, 'no row');
  await is(false, { data: null, error: { message: 'relation does not exist' } }, 'query error');
  await is(false, new Error('network'), 'thrown');
});
