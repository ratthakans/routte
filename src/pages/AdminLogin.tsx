import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

const AdminLogin = () => {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // If already an admin, jump straight to /admin
  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return;
      const { data: isAdmin } = await supabase.rpc('has_role', {
        _user_id: s.session.user.id,
        _role: 'admin',
      });
      if (isAdmin) navigate('/admin', { replace: true });
    })();
  }, [navigate]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) return;
    setLoading(true);
    try {
      // No pre-signOut: a successful sign-in replaces the session anyway, and
      // a typo'd password shouldn't cost the admin their current session.
      const { data, error } = await supabase.auth.signInWithPassword({
        email: username.trim().toLowerCase(),
        password,
      });
      if (error || !data.session) {
        toast.error('Invalid username or password');
        return;
      }
      const { data: isAdmin, error: roleErr } = await supabase.rpc('has_role', {
        _user_id: data.session.user.id,
        _role: 'admin',
      });
      if (roleErr || !isAdmin) {
        await supabase.auth.signOut();
        toast.error('This account does not have admin access');
        return;
      }
      toast.success('Welcome back, admin');
      navigate('/admin', { replace: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-background flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center gap-3 mb-8">
          <div className="w-12 h-12 rounded-xl bg-gradient-accent flex items-center justify-center shadow-lg shadow-accent/25">
            <Shield className="w-6 h-6 text-accent-foreground" />
          </div>
          <div className="text-center">
            <div className="font-logo text-lg tracking-[0.3em]">ROUTTE</div>
            <div className="text-[10px] font-mono-data uppercase tracking-[0.25em] text-muted-foreground mt-1">
              Admin Backoffice
            </div>
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="space-y-3 p-5 rounded-2xl border hairline bg-card/40 backdrop-blur-md"
        >
          <div className="space-y-1.5">
            <label className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">
              Email
            </label>
            <Input
              type="email"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              placeholder="Admin email"
              className="bg-background/60"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">
              Password
            </label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="Admin password"
              className="bg-background/60"
            />
          </div>
          <Button
            type="submit"
            disabled={loading}
            className="w-full bg-accent text-accent-foreground hover:bg-accent/90 shadow-lg shadow-accent/25"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Sign in'}
          </Button>
        </form>

        <p className="text-[10px] text-center text-muted-foreground mt-6 font-mono-data uppercase tracking-wider">
          Restricted area · authorized personnel only
        </p>
      </div>
    </div>
  );
};

export default AdminLogin;
