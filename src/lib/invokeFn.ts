// Binds the shared, backend-agnostic invoke wrapper to this app's Supabase client.
// The logic lives in src/shared/lib/invokeFn so the website can reuse it.
import { supabase } from '@/integrations/supabase/client';
import { createInvokeFn } from '@/shared/lib/invokeFn';

export { InvokeError, type InvokeOpts } from '@/shared/lib/invokeFn';

export const { invokeFn, streamFn } = createInvokeFn({
  invoke: (name, opts) => supabase.functions.invoke(name, opts),
  getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token,
  functionsUrl: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`,
  anonKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
});
