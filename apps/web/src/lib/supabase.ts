// The browser Supabase client for the public site. Public pages import it on demand (after first paint).
// Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY on the Vercel project.
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://not-configured.invalid';
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'not-configured';

export const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
