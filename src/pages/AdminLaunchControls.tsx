import { useCallback, useEffect, useState } from 'react';
import { Loader2, Rocket, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { useConfirm } from '@/admin/useConfirm';
import { LoadingState, ErrorState } from '@/admin/ui';

interface MinBuild { app: string; min_build: number; message: string | null; updated_at: string }
interface AllowRow { email: string; note: string | null; created_at: string }
interface DemoUser { user_id: string; email: string }
interface LaunchState {
  member_open: boolean;
  closed_title: string | null;
  closed_message: string | null;
  preview_catalogue: boolean;
  min_builds: MinBuild[];
  allowlist: AllowRow[];
  demo_users: DemoUser[];
}

// The generated types don't know these functions yet, so call them untyped.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (fn: string, args?: Record<string, unknown>) => (supabase.rpc as any)(fn, args);

const Card = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <section className="rounded-xl border hairline surface-1 p-4 space-y-3">
    <div>
      <h2 className="font-display font-semibold text-sm">{title}</h2>
      {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
    </div>
    {children}
  </section>
);

const MinBuildRow = ({ app, row, onSaved }: { app: 'member' | 'merchant'; row?: MinBuild; onSaved: () => void }) => {
  const confirm = useConfirm();
  const [build, setBuild] = useState(String(row?.min_build ?? 0));
  const [msg, setMsg] = useState(row?.message ?? '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setBuild(String(row?.min_build ?? 0)); setMsg(row?.message ?? ''); }, [row]);

  const save = async () => {
    const n = Number(build);
    if (!Number.isInteger(n) || n < 0) return toast.error('Build must be a whole number, 0 or more');
    if (n > (row?.min_build ?? 0)
      && !(await confirm({
        title: `Raise the minimum ${app} build to ${n}?`,
        description: 'Every install older than this build is blocked until the person updates — including a venue mid-service.',
        details: [{ label: 'App', value: app }, { label: 'From → to', value: `${row?.min_build ?? 0} → ${n}` }, { label: 'Effect', value: `Builds below ${n} are blocked` }],
        confirmLabel: 'Raise minimum', destructive: true,
      }))) return;
    setBusy(true);
    const { error } = await rpc('admin_set_min_build', { p_app: app, p_min_build: n, p_message: msg.trim() || null });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Minimum ${app} build saved`);
    onSaved();
  };

  return (
    <div className="grid gap-2 sm:grid-cols-[110px_90px_1fr_auto] items-center">
      <div className="text-sm font-medium capitalize">{app}</div>
      <Input type="number" min={0} value={build} onChange={(e) => setBuild(e.target.value)} aria-label={`${app} minimum build`} />
      <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Message shown to blocked users" />
      <Button size="sm" onClick={save} disabled={busy}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}</Button>
    </div>
  );
};

const AdminLaunchControls = () => {
  const confirm = useConfirm();
  const [state, setState] = useState<LaunchState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newNote, setNewNote] = useState('');
  const [demoEmail, setDemoEmail] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await rpc('admin_get_launch');
    if (error || !data) {
      setLoadError(error?.message || 'No data returned');
      setLoading(false);
      return;
    }
    const s = data as LaunchState;
    setLoadError(null);
    setState({ ...s, min_builds: s.min_builds || [], allowlist: s.allowlist || [], demo_users: s.demo_users || [] });
    setTitle(s.closed_title || '');
    setMessage(s.closed_message || '');
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // Runs one write, reports it, reloads. Returns whether it worked.
  const run = async (key: string, fn: string, args: Record<string, unknown>, ok: string) => {
    setBusy(key);
    const { error } = await rpc(fn, args);
    setBusy(null);
    if (error) { toast.error(error.message); return false; }
    toast.success(ok);
    await load();
    return true;
  };

  const setGate = async (open: boolean) => {
    if (!state) return;
    if (open) {
      const ok = await confirm({
        title: 'Open the member app to everyone?',
        description: 'Launch is cancelled under direction v9 — the member app should stay closed. Opening it lets anyone with the app sign in and use Routte straight away.',
        details: [{ label: 'Effect', value: 'Everyone gets in, not just the allowlist' }],
        confirmLabel: 'Open to everyone', destructive: true, typeToConfirm: 'OPEN',
      });
      if (!ok) return;
    } else if (!(await confirm({
      title: 'Close the member app again?',
      description: 'Only admins, demo accounts, invited Routte 100 and the allowlist will get in.',
      confirmLabel: 'Close the app',
    }))) return;
    run('gate', 'admin_set_launch', {
      p_member_open: open, p_closed_title: title.trim() || null, p_closed_message: message.trim() || null,
    }, open ? 'Member app is open to everyone' : 'Member app is closed');
  };

  const saveClosedText = () => state && run('text', 'admin_set_launch', {
    p_member_open: state.member_open, p_closed_title: title.trim() || null, p_closed_message: message.trim() || null,
  }, 'Closed-screen text saved');

  const togglePreview = async (on: boolean) => {
    if (!(await confirm({
      title: `${on ? 'Show' : 'Hide'} the sample venues?`,
      description: "Also change the route engine's PREVIEW_CATALOGUE secret in Supabase to match, or the engine and the app will disagree.",
      details: [{ label: 'Effect', value: on ? 'All members see the sample venues' : 'Only admin and demo accounts see them' }],
      confirmLabel: on ? 'Show sample venues' : 'Hide sample venues',
    }))) return;
    run('preview', 'admin_set_preview_catalogue', { p_enabled: on }, `Sample catalogue ${on ? 'on' : 'off'}`);
  };

  const addAllow = async () => {
    const email = newEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast.error('Enter a valid email');
    if (await run('allow-add', 'admin_allowlist_add', { p_email: email, p_note: newNote.trim() || null }, `${email} added`)) {
      setNewEmail(''); setNewNote('');
    }
  };

  const removeAllow = async (email: string) => {
    if (!(await confirm({ title: `Remove ${email} from the allowlist?`, description: 'They lose early access while the app is closed.', confirmLabel: 'Remove', destructive: true }))) return;
    run(`allow-${email}`, 'admin_allowlist_remove', { p_email: email }, `${email} removed`);
  };

  const setDemo = async (email: string, on: boolean) => {
    const e = email.trim().toLowerCase();
    if (!e) return toast.error('Enter an email');
    if (!on && !(await confirm({ title: `Remove the demo role from ${e}?`, description: 'They stop seeing the sample venues and lose early access.', confirmLabel: 'Remove role', destructive: true }))) return;
    if (await run(`demo-${e}`, 'admin_set_demo_role', { p_email: e, p_on: on }, on ? `${e} is now a demo account` : `${e} is no longer a demo account`)) {
      if (on) setDemoEmail('');
    }
  };

  if (loading) return <LoadingState />;
  if (loadError || !state) {
    return (
      <div className="space-y-2 max-w-xl">
        <ErrorState message={loadError || 'No data'} onRetry={() => { setLoading(true); load(); }} />
        <p className="text-xs text-muted-foreground">If this says the function doesn't exist, the launch-controls migration hasn't been applied yet.</p>
      </div>
    );
  }

  const mb = (app: string) => state.min_builds.find((r) => r.app === app);

  return (
    <div className="space-y-4 max-w-3xl">
      <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm font-medium">
        Launch cancelled under direction v9 — keep the member app closed.
      </div>

      <Card title="Member app gate" hint="Closed: only admins, demo accounts, invited Routte 100 and the allowlist get in. Open: everyone.">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className={`text-sm font-semibold ${state.member_open ? 'text-destructive' : ''}`}>
              {state.member_open ? 'OPEN to everyone' : 'Closed (pre-launch)'}
            </div>
          </div>
          <Switch checked={state.member_open} disabled={busy === 'gate'} onCheckedChange={setGate} aria-label="Member app open" />
        </div>
        <div className="space-y-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Closed screen title" />
          <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Closed screen message" rows={3} />
          <Button size="sm" variant="outline" onClick={saveClosedText} disabled={busy === 'text'}>Save closed-screen text</Button>
        </div>
      </Card>

      <Card title="Early-access allowlist" hint="Emails let in while the app is closed (e.g. the App Review account).">
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="email@example.com" type="email" />
          <Input value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="Note (optional)" />
          <Button size="sm" onClick={addAllow} disabled={busy === 'allow-add'}>Add</Button>
        </div>
        {state.allowlist.length === 0 ? (
          <p className="text-xs text-muted-foreground">Nobody on the list.</p>
        ) : (
          <ul className="divide-y hairline">
            {state.allowlist.map((r) => (
              <li key={r.email} className="py-2 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="truncate">{r.email}</div>
                  {r.note && <div className="text-xs text-muted-foreground truncate">{r.note}</div>}
                </div>
                <Button size="icon" variant="ghost" aria-label={`Remove ${r.email}`} disabled={busy === `allow-${r.email}`} onClick={() => removeAllow(r.email)}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Demo accounts" hint="Demo accounts see the sample venues and get past the gate. The account must already exist.">
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <Input value={demoEmail} onChange={(e) => setDemoEmail(e.target.value)} placeholder="account email" type="email" />
          <Button size="sm" onClick={() => setDemo(demoEmail, true)}>Make demo</Button>
        </div>
        {state.demo_users.length === 0 ? (
          <p className="text-xs text-muted-foreground">No demo accounts.</p>
        ) : (
          <ul className="divide-y hairline">
            {state.demo_users.map((u) => (
              <li key={u.user_id} className="py-2 flex items-center justify-between gap-3 text-sm">
                <span className="truncate">{u.email}</span>
                <Button size="icon" variant="ghost" aria-label={`Remove demo role from ${u.email}`} onClick={() => setDemo(u.email, false)}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Sample catalogue" hint="The fictional demo venues, labelled in the app. On: every member sees them. Off: admin and demo accounts only.">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm font-semibold">{state.preview_catalogue ? 'Visible to all members' : 'Hidden (admin/demo only)'}</div>
          <Switch checked={state.preview_catalogue} disabled={busy === 'preview'} onCheckedChange={togglePreview} aria-label="Sample catalogue visible" />
        </div>
        <p className="text-xs text-amber-600 dark:text-amber-400">
          This does not change the route engine. Set its <code>PREVIEW_CATALOGUE</code> secret in Supabase to the same value.
        </p>
      </Card>

      <Card title="Minimum app build" hint="Installs older than this build are blocked and shown the message. 0 means no block.">
        <p className="text-xs text-amber-600 dark:text-amber-400">Raising a number locks out everyone on an older install, including a venue mid-service.</p>
        <MinBuildRow app="member" row={mb('member')} onSaved={load} />
        <MinBuildRow app="merchant" row={mb('merchant')} onSaved={load} />
      </Card>
    </div>
  );
};

export default AdminLaunchControls;
