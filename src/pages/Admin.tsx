import { useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, MapPin, Users, ShieldOff, Loader2, Plus, Search, Trash2,
  ArrowLeft, ExternalLink, Upload, Edit, Star, MessageSquare, FileUp, BarChart3, Inbox, Activity,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger,
  SidebarFooter, SidebarHeader,
} from '@/components/ui/sidebar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { BulkUploadDialog } from '@/components/admin/BulkUploadDialog';
import { SubscriptionPanel } from '@/components/admin/SubscriptionPanel';
import { daysUntil, type Tier } from '@/lib/poiTiers';

type Section = 'overview' | 'pois' | 'users' | 'reviews';

interface POI {
  id: string;
  name: string;
  type: 'public' | 'commercial';
  category: string;
  city: string;
  lat: number;
  lng: number;
  is_active: boolean;
  created_at?: string;
  explore_category?: 'places' | 'food' | 'activities' | null;
  mood?: string | null;
  rating?: number | null;
  reviews?: number | null;
  highlights?: string[] | null;
  opening_hours?: string | null;
  dwell_minutes?: number | null;
  crowd_level?: 'Quiet' | 'Moderate' | 'Busy' | null;
  description?: string | null;
  photo_url?: string | null;
  address?: string | null;
  district?: string | null;
  province?: string | null;
  country?: string | null;
  postal_code?: string | null;
  place_id?: string | null;
  phone?: string | null;
  website?: string | null;
  social_url?: string | null;
  price_range?: string | null;
  cover_photo_url?: string | null;
  tags?: string[] | null;
  best_time?: string[] | null;
  suggested_for?: string[] | null;
  priority_score?: number | null;
  accessibility?: boolean | null;
  verified?: boolean | null;
  google_maps_url?: string | null;
}

interface SubRow {
  poi_id: string;
  tier: Tier;
  expires_at: string;
}

interface ProfileRow {
  user_id: string;
  display_name: string | null;
  created_at?: string;
  is_admin: boolean;
}

interface ReviewRow {
  id: string;
  user_id: string;
  poi_name: string;
  city: string | null;
  rating: number;
  body: string | null;
  created_at: string;
}

const sectionItems = [
  { id: 'overview' as Section, label: 'Overview', icon: LayoutDashboard },
  { id: 'pois' as Section, label: 'POIs', icon: MapPin },
  { id: 'reviews' as Section, label: 'Reviews', icon: MessageSquare },
  { id: 'users' as Section, label: 'Users', icon: Users },
];

const Admin = () => {
  const navigate = useNavigate();
  const [section, setSection] = useState<Section>('overview');
  const [authChecking, setAuthChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [pois, setPois] = useState<POI[]>([]);
  const [users, setUsers] = useState<ProfileRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const { data: sessionRes } = await supabase.auth.getSession();
      if (!sessionRes.session) { navigate('/admin/login', { replace: true }); return; }
      const { data: adminFlag } = await supabase.rpc('has_role', {
        _user_id: sessionRes.session.user.id,
        _role: 'admin',
      });
      const admin = !!adminFlag;
      if (cancelled) return;
      setIsAdmin(admin);
      setAuthChecking(false);
    };
    const { data: sub } = supabase.auth.onAuthStateChange(() => { check(); });
    check();
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, [navigate]);

  const [subs, setSubs] = useState<SubRow[]>([]);

  const loadPois = async () => {
    const { data, error } = await supabase.from('pois').select('*').order('created_at', { ascending: false });
    if (error) toast.error(error.message);
    setPois((data as any) || []);
    const { data: s } = await supabase.from('poi_subscriptions').select('poi_id, tier, expires_at');
    setSubs((s as any) || []);
  };
  const loadUsers = async () => {
    const { data: profiles } = await supabase.from('profiles').select('user_id, display_name, created_at');
    const { data: roles } = await supabase.from('user_roles').select('user_id, role');
    const adminSet = new Set((roles || []).filter((r: any) => r.role === 'admin').map((r: any) => r.user_id));
    setUsers(((profiles as any) || []).map((p: any) => ({ ...p, is_admin: adminSet.has(p.user_id) })));
  };
  const loadReviews = async () => {
    const { data, error } = await supabase
      .from('poi_reviews')
      .select('id, user_id, poi_name, city, rating, body, created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) toast.error(error.message);
    setReviews((data as any) || []);
  };

  useEffect(() => { if (isAdmin) { loadPois(); loadUsers(); loadReviews(); } }, [isAdmin]);

  if (authChecking) {
    return <div className="min-h-screen flex items-center justify-center bg-background"><Loader2 className="w-5 h-5 animate-spin text-accent" /></div>;
  }
  if (!isAdmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background px-6 text-center gap-3">
        <ShieldOff className="w-8 h-8 text-muted-foreground" />
        <h1 className="text-lg font-display font-bold text-foreground">Admin only</h1>
        <p className="text-sm text-muted-foreground max-w-xs">You need the admin role to manage POIs and users.</p>
        <div className="flex gap-2 mt-2">
          <Button variant="outline" onClick={() => navigate('/home')}>Back home</Button>
          <Button onClick={async () => { await supabase.auth.signOut(); navigate('/admin/login', { replace: true }); }}>Switch account</Button>
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider defaultOpen>
      <div className="min-h-screen flex w-full bg-background">
        <Sidebar collapsible="icon" className="border-r hairline">
          <SidebarHeader className="px-4 py-4 border-b hairline">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-gradient-accent flex items-center justify-center text-accent-foreground font-display font-bold text-xs">R</div>
              <div className="flex flex-col group-data-[collapsible=icon]:hidden">
                <span className="font-logo text-sm leading-none">ROUTTE</span>
                <span className="text-[9px] font-mono-data text-muted-foreground uppercase tracking-wider">Admin</span>
              </div>
            </div>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Workspace</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {sectionItems.map((it) => (
                    <SidebarMenuItem key={it.id}>
                      <SidebarMenuButton onClick={() => setSection(it.id)} isActive={section === it.id}>
                        <it.icon className="w-4 h-4" />
                        <span>{it.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                  <SidebarMenuItem>
                    <SidebarMenuButton onClick={() => navigate('/admin/analytics')}>
                      <BarChart3 className="w-4 h-4" />
                      <span>Analytics</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton onClick={() => navigate('/admin/claims')}>
                      <Inbox className="w-4 h-4" />
                      <span>Claims</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton onClick={() => navigate('/admin/web-vitals')}>
                      <Activity className="w-4 h-4" />
                      <span>Web Vitals</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter className="border-t hairline p-3">
            <Button variant="ghost" size="sm" className="justify-start gap-2" onClick={() => navigate('/home')}>
              <ArrowLeft className="w-4 h-4" /> <span className="group-data-[collapsible=icon]:hidden">Back to app</span>
            </Button>
          </SidebarFooter>
        </Sidebar>

        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 border-b hairline flex items-center gap-3 px-4 surface-1">
            <SidebarTrigger />
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Admin</span>
              <span className="text-muted-foreground/40">/</span>
              <span className="font-medium capitalize">{section}</span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <a href="/home" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                Live app <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
            {section === 'overview' && <Overview pois={pois} users={users} reviews={reviews} subs={subs} onJump={setSection} />}
            {section === 'pois' && <POIsView pois={pois} subs={subs} reload={loadPois} />}
            {section === 'reviews' && <ReviewsView reviews={reviews} reload={loadReviews} />}
            {section === 'users' && <UsersView users={users} reload={loadUsers} />}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

const Overview = ({ pois, users, reviews, subs, onJump }: { pois: POI[]; users: ProfileRow[]; reviews: ReviewRow[]; subs: SubRow[]; onJump: (s: Section) => void }) => {
  const activeSubs = subs.filter((s) => new Date(s.expires_at) > new Date());
  const expiringSoon = activeSubs.filter((s) => daysUntil(s.expires_at) <= 7).length;
  const stats = [
    { label: 'Total POIs', value: pois.length, hint: `${pois.filter((p) => p.is_active).length} active`, accent: true },
    { label: 'Commercial', value: pois.filter((p) => p.type === 'commercial').length, hint: `${activeSubs.length} subscribed` },
    { label: 'Expiring ≤7d', value: expiringSoon, hint: 'Renewal needed' },
    { label: 'Users', value: users.length, hint: `${users.filter((u) => u.is_admin).length} admin` },
    { label: 'Reviews', value: reviews.length, hint: 'Last 200' },
  ];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold tracking-tight">Welcome back</h1>
        <p className="text-sm text-muted-foreground">Operational snapshot for the ROUTTE network.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map((s) => (
          <button key={s.label} onClick={() => onJump(s.label === 'Reviews' ? 'reviews' : s.label === 'Users' ? 'users' : 'pois')}
            className="text-left surface-1 border hairline rounded-xl p-4 shadow-card hover:border-accent/40">
            <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">{s.label}</p>
            <p className={`text-3xl font-display font-bold mt-1 ${s.accent ? 'text-accent' : ''}`}>{s.value}</p>
            <p className="text-xs text-muted-foreground mt-1">{s.hint}</p>
          </button>
        ))}
      </div>
    </div>
  );
};

/* ---------- POIs ---------- */
const EMPTY_FORM: Partial<POI> = {
  name: '', type: 'public', category: 'attraction', city: '', lat: 0, lng: 0,
  explore_category: 'places', mood: '', rating: 4.5, reviews: 0, highlights: [],
  opening_hours: '', dwell_minutes: 50, crowd_level: 'Moderate', description: '', photo_url: '',
  address: '', district: '', province: '', country: 'TH', postal_code: '',
  place_id: '', phone: '', website: '', social_url: '', price_range: '',
  cover_photo_url: '', tags: [], best_time: [], suggested_for: [],
  priority_score: 0, accessibility: false, verified: false, google_maps_url: '',
};

const POIsView = ({ pois, subs, reload }: { pois: POI[]; subs: SubRow[]; reload: () => void }) => {
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'public' | 'commercial'>('all');
  const [tierFilter, setTierFilter] = useState<'all' | 'subscribed' | 'expiring' | 'expired' | 'none'>('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<POI>>(EMPTY_FORM);
  const [highlightInput, setHighlightInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const subByPoi = useMemo(() => {
    const m = new Map<string, SubRow>();
    subs.forEach((s) => {
      const prev = m.get(s.poi_id);
      if (!prev || new Date(s.expires_at) > new Date(prev.expires_at)) m.set(s.poi_id, s);
    });
    return m;
  }, [subs]);

  const filtered = useMemo(() => pois.filter((p) => {
    if (typeFilter !== 'all' && p.type !== typeFilter) return false;
    if (q && !`${p.name} ${p.city} ${p.category}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (tierFilter !== 'all') {
      const s = subByPoi.get(p.id);
      const active = s && new Date(s.expires_at) > new Date();
      if (tierFilter === 'none' && s) return false;
      if (tierFilter === 'subscribed' && !active) return false;
      if (tierFilter === 'expiring' && (!active || daysUntil(s!.expires_at) > 7)) return false;
      if (tierFilter === 'expired' && (!s || active)) return false;
    }
    return true;
  }), [pois, q, typeFilter, tierFilter, subByPoi]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setHighlightInput('');
    setSheetOpen(true);
  };

  const openEdit = (p: POI) => {
    setEditingId(p.id);
    setForm({ ...p });
    setHighlightInput('');
    setSheetOpen(true);
  };

  const save = async () => {
    if (!form.name || !form.city) return toast.error('Name and city required');
    const payload: any = {
      name: form.name, type: form.type, category: form.category, city: form.city,
      lat: form.lat, lng: form.lng,
      explore_category: form.explore_category || null,
      mood: form.mood || null,
      rating: form.rating ?? null,
      reviews: form.reviews ?? 0,
      highlights: form.highlights || [],
      opening_hours: form.opening_hours || null,
      dwell_minutes: form.dwell_minutes || 50,
      crowd_level: form.crowd_level || null,
      description: form.description || null,
      photo_url: form.photo_url || null,
      address: form.address || null,
      district: form.district || null,
      province: form.province || null,
      country: form.country || 'TH',
      postal_code: form.postal_code || null,
      place_id: form.place_id || null,
      phone: form.phone || null,
      website: form.website || null,
      social_url: form.social_url || null,
      price_range: form.price_range || null,
      cover_photo_url: form.cover_photo_url || null,
      tags: form.tags || [],
      best_time: form.best_time || [],
      suggested_for: form.suggested_for || [],
      priority_score: form.priority_score ?? 0,
      accessibility: !!form.accessibility,
      verified: !!form.verified,
      google_maps_url: form.google_maps_url || null,
    };
    if (editingId) {
      const { error } = await supabase.from('pois').update(payload).eq('id', editingId);
      if (error) return toast.error(error.message);
      toast.success('POI updated');
    } else {
      const { data: sess } = await supabase.auth.getSession();
      const { error } = await supabase.from('pois').insert({ ...payload, created_by: sess.session?.user.id } as any);
      if (error) return toast.error(error.message);
      toast.success('POI created');
    }
    setSheetOpen(false);
    reload();
  };

  const toggleActive = async (p: POI) => {
    const { error } = await supabase.from('pois').update({ is_active: !p.is_active } as any).eq('id', p.id);
    if (error) return toast.error(error.message);
    reload();
  };

  const remove = async (id: string) => {
    if (!confirm('Delete this POI?')) return;
    const { error } = await supabase.from('pois').delete().eq('id', id);
    if (error) return toast.error(error.message);
    toast.success('Deleted');
    reload();
  };

  const onUploadPhoto = async (file: File) => {
    setUploading(true);
    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const id = editingId || crypto.randomUUID();
      const path = `${id}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('poi-photos').upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data } = supabase.storage.from('poi-photos').getPublicUrl(path);
      setForm((f) => ({ ...f, photo_url: data.publicUrl }));
      toast.success('Photo uploaded');
    } catch (e: any) {
      toast.error(e.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const addHighlight = () => {
    const v = highlightInput.trim();
    if (!v) return;
    setForm((f) => ({ ...f, highlights: [...(f.highlights || []), v] }));
    setHighlightInput('');
  };
  const removeHighlight = (i: number) => {
    setForm((f) => ({ ...f, highlights: (f.highlights || []).filter((_, idx) => idx !== i) }));
  };
  const addTag = () => {
    const v = tagInput.trim();
    if (!v) return;
    setForm((f) => ({ ...f, tags: [...(f.tags || []), v] }));
    setTagInput('');
  };
  const removeTag = (i: number) => {
    setForm((f) => ({ ...f, tags: (f.tags || []).filter((_, idx) => idx !== i) }));
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight">Points of Interest</h1>
          <p className="text-sm text-muted-foreground">Manage the places ORIONS AI can pick from.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setBulkOpen(true)} className="gap-2">
            <FileUp className="w-4 h-4" /> Bulk upload
          </Button>
          <Button onClick={openCreate} className="gap-2"><Plus className="w-4 h-4" /> New POI</Button>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 max-w-sm min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search POIs…" className="pl-9 h-9" />
        </div>
        <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as any)}>
          <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="public">Public</SelectItem>
            <SelectItem value="commercial">Commercial</SelectItem>
          </SelectContent>
        </Select>
        <Select value={tierFilter} onValueChange={(v) => setTierFilter(v as any)}>
          <SelectTrigger className="w-44 h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All subscriptions</SelectItem>
            <SelectItem value="subscribed">Active subscription</SelectItem>
            <SelectItem value="expiring">Expiring ≤7d</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="none">No subscription</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground font-mono-data ml-auto">{filtered.length} / {pois.length}</span>
      </div>

      <div className="surface-1 border hairline rounded-xl overflow-hidden shadow-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>City</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Tier</TableHead>
              <TableHead>Expires</TableHead>
              <TableHead>Active</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow><TableCell colSpan={7} className="text-center text-xs text-muted-foreground py-12">No POIs match. Click <strong>New POI</strong> or <strong>Bulk upload</strong>.</TableCell></TableRow>
            )}
            {filtered.map((p) => {
              const s = subByPoi.get(p.id);
              const subActive = s && new Date(s.expires_at) > new Date();
              const days = s ? daysUntil(s.expires_at) : 0;
              // Status precedence: inactive > expiring > expired > paid > active
              let status: { label: string; cls: string } = { label: 'Active', cls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' };
              if (!p.is_active) status = { label: 'Inactive', cls: 'bg-muted text-muted-foreground border-border' };
              else if (subActive && days <= 7) status = { label: `Expiring ${days}d`, cls: 'bg-amber-500/15 text-amber-500 border-amber-500/30' };
              else if (s && !subActive) status = { label: 'Expired', cls: 'bg-destructive/15 text-destructive border-destructive/30' };
              else if (subActive) status = { label: 'Paid', cls: 'bg-accent/20 text-accent border-accent/40' };
              return (
                <TableRow key={p.id}>
                  <TableCell className="font-medium flex items-center gap-2">
                    {p.photo_url && <img src={p.photo_url} alt="" className="w-8 h-8 rounded object-cover" />}
                    <span>{p.name}</span>
                    {p.verified && <Badge variant="secondary" className="text-[9px]">✓</Badge>}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{p.city}</TableCell>
                  <TableCell><Badge variant={p.type === 'commercial' ? 'default' : 'secondary'} className="text-[10px]">{p.type}</Badge></TableCell>
                  <TableCell>
                    {s ? <Badge className="capitalize text-[10px]" variant={subActive ? 'default' : 'secondary'}>{s.tier}</Badge> : <span className="text-muted-foreground text-xs">—</span>}
                  </TableCell>
                  <TableCell className={`text-xs ${s && subActive && days < 7 ? 'text-amber-500 font-medium' : 'text-muted-foreground'}`}>
                    {s ? (subActive ? `${days}d` : 'Expired') : '—'}
                  </TableCell>
                  <TableCell>
                    <button
                      onClick={() => toggleActive(p)}
                      title="Click to toggle active"
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-medium transition hover:opacity-80 ${status.cls}`}
                    >
                      ● {status.label}
                    </button>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" asChild title="Partner stats">
                      <a href={`/admin/poi/${p.id}`}><BarChart3 className="w-4 h-4" /></a>
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => openEdit(p)}><Edit className="w-4 h-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(p.id)} className="text-muted-foreground hover:text-destructive">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{editingId ? 'Edit POI' : 'New POI'}</SheetTitle>
            <SheetDescription>Curate the data the AI will use.</SheetDescription>
          </SheetHeader>

          <div className="space-y-4 py-4">
            {/* Photo */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">Photo</label>
              {form.photo_url ? (
                <div className="relative w-full h-40 rounded-lg overflow-hidden border hairline">
                  <img src={form.photo_url} alt="" className="w-full h-full object-cover" />
                  <button onClick={() => setForm({ ...form, photo_url: '' })} className="absolute top-2 right-2 w-7 h-7 rounded-full bg-background/80 flex items-center justify-center">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button onClick={() => fileRef.current?.click()} disabled={uploading}
                  className="w-full h-32 rounded-lg border-2 border-dashed hairline flex flex-col items-center justify-center gap-1 text-muted-foreground hover:border-accent/50 hover:text-accent transition">
                  {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
                  <span className="text-xs">{uploading ? 'Uploading…' : 'Click to upload'}</span>
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/*" className="hidden"
                onChange={(e) => e.target.files?.[0] && onUploadPhoto(e.target.files[0])} />
            </div>

            <Field label="Name">
              <Input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Grand Plaza" />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">Public</SelectItem>
                    <SelectItem value="commercial">Commercial</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Explore tab">
                <Select value={form.explore_category || 'places'} onValueChange={(v) => setForm({ ...form, explore_category: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="places">Places</SelectItem>
                    <SelectItem value="food">Food & Cafés</SelectItem>
                    <SelectItem value="activities">Activities</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Category"><Input value={form.category || ''} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Temple" /></Field>
              <Field label="Mood"><Input value={form.mood || ''} onChange={(e) => setForm({ ...form, mood: e.target.value })} placeholder="Serene" /></Field>
            </div>

            <Field label="City"><Input value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Bangkok, Thailand" /></Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Lat"><Input type="number" step="any" value={form.lat || ''} onChange={(e) => setForm({ ...form, lat: parseFloat(e.target.value) || 0 })} /></Field>
              <Field label="Lng"><Input type="number" step="any" value={form.lng || ''} onChange={(e) => setForm({ ...form, lng: parseFloat(e.target.value) || 0 })} /></Field>
            </div>

            <Field label="Description">
              <Textarea value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} placeholder="Short evocative description…" />
            </Field>

            <div className="grid grid-cols-3 gap-3">
              <Field label="Rating">
                <Input type="number" step="0.1" min="0" max="5" value={form.rating ?? ''} onChange={(e) => setForm({ ...form, rating: parseFloat(e.target.value) || 0 })} />
              </Field>
              <Field label="Reviews">
                <Input type="number" value={form.reviews ?? 0} onChange={(e) => setForm({ ...form, reviews: parseInt(e.target.value) || 0 })} />
              </Field>
              <Field label="Dwell (min)">
                <Input type="number" value={form.dwell_minutes ?? 50} onChange={(e) => setForm({ ...form, dwell_minutes: parseInt(e.target.value) || 50 })} />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Opening hours"><Input value={form.opening_hours || ''} onChange={(e) => setForm({ ...form, opening_hours: e.target.value })} placeholder="08:00 – 18:00" /></Field>
              <Field label="Crowd level">
                <Select value={form.crowd_level || 'Moderate'} onValueChange={(v) => setForm({ ...form, crowd_level: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Quiet">Quiet</SelectItem>
                    <SelectItem value="Moderate">Moderate</SelectItem>
                    <SelectItem value="Busy">Busy</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field label="Highlights">
              <div className="flex gap-2">
                <Input value={highlightInput} onChange={(e) => setHighlightInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addHighlight())}
                  placeholder="single-origin beans" />
                <Button type="button" variant="outline" onClick={addHighlight}>Add</Button>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {(form.highlights || []).map((h, i) => (
                  <span key={i} className="px-2 py-0.5 rounded-full bg-secondary text-[10px] inline-flex items-center gap-1">
                    {h}
                    <button onClick={() => removeHighlight(i)} className="hover:text-destructive">×</button>
                  </span>
                ))}
              </div>
            </Field>

            {/* Location detail */}
            <div className="pt-2 border-t hairline">
              <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground mb-2">Location</p>
              <Field label="Address"><Input value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="123 Sukhumvit Rd" /></Field>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <Field label="District"><Input value={form.district || ''} onChange={(e) => setForm({ ...form, district: e.target.value })} /></Field>
                <Field label="Province"><Input value={form.province || ''} onChange={(e) => setForm({ ...form, province: e.target.value })} /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <Field label="Postal code"><Input value={form.postal_code || ''} onChange={(e) => setForm({ ...form, postal_code: e.target.value })} /></Field>
                <Field label="Google Place ID"><Input value={form.place_id || ''} onChange={(e) => setForm({ ...form, place_id: e.target.value })} placeholder="ChIJ…" /></Field>
              </div>
              <div className="mt-3">
                <Field label="Google Maps link">
                  <div className="flex gap-2">
                    <Input
                      value={form.google_maps_url || ''}
                      onChange={(e) => setForm({ ...form, google_maps_url: e.target.value })}
                      placeholder="https://maps.google.com/?q=..."
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        if (!form.lat || !form.lng) return toast.error('Set lat/lng first');
                        const url = form.place_id
                          ? `https://www.google.com/maps/search/?api=1&query=${form.lat},${form.lng}&query_place_id=${form.place_id}`
                          : `https://www.google.com/maps/search/?api=1&query=${form.lat},${form.lng}`;
                        setForm({ ...form, google_maps_url: url });
                      }}
                    >
                      Auto
                    </Button>
                    {form.google_maps_url && (
                      <Button type="button" variant="outline" size="icon" asChild>
                        <a href={form.google_maps_url} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4" /></a>
                      </Button>
                    )}
                  </div>
                </Field>
              </div>
            </div>

            {/* Contact & links */}
            <div className="pt-2 border-t hairline">
              <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground mb-2">Contact & Pricing</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Phone"><Input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+66…" /></Field>
                <Field label="Price range">
                  <Select value={form.price_range || ''} onValueChange={(v) => setForm({ ...form, price_range: v })}>
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="$">$ Budget</SelectItem>
                      <SelectItem value="$$">$$ Moderate</SelectItem>
                      <SelectItem value="$$$">$$$ Upscale</SelectItem>
                      <SelectItem value="$$$$">$$$$ Luxury</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Field label="Website" >
                <Input value={form.website || ''} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://…" />
              </Field>
              <Field label="Social URL (IG/FB/Line)">
                <Input value={form.social_url || ''} onChange={(e) => setForm({ ...form, social_url: e.target.value })} placeholder="https://instagram.com/…" />
              </Field>
            </div>

            {/* Tags */}
            <Field label="Tags (used by AI mood matching)">
              <div className="flex gap-2">
                <Input value={tagInput} onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                  placeholder="pet-friendly, wifi, romantic…" />
                <Button type="button" variant="outline" onClick={addTag}>Add</Button>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {(form.tags || []).map((t, i) => (
                  <span key={i} className="px-2 py-0.5 rounded-full bg-accent/15 text-accent text-[10px] inline-flex items-center gap-1">
                    {t}
                    <button onClick={() => removeTag(i)} className="hover:text-destructive">×</button>
                  </span>
                ))}
              </div>
            </Field>

            {/* Suggestion boost */}
            <div className="grid grid-cols-3 gap-3">
              <Field label="Priority boost">
                <Input type="number" value={form.priority_score ?? 0} onChange={(e) => setForm({ ...form, priority_score: parseInt(e.target.value) || 0 })} />
              </Field>
              <Field label="Verified">
                <div className="h-9 flex items-center"><Switch checked={!!form.verified} onCheckedChange={(v) => setForm({ ...form, verified: v })} /></div>
              </Field>
              <Field label="Accessible">
                <div className="h-9 flex items-center"><Switch checked={!!form.accessibility} onCheckedChange={(v) => setForm({ ...form, accessibility: v })} /></div>
              </Field>
            </div>

            {/* Subscription panel (commercial + saved) */}
            {form.type === 'commercial' && editingId && (
              <SubscriptionPanel poiId={editingId} />
            )}
            {form.type === 'commercial' && !editingId && (
              <p className="text-[11px] text-muted-foreground bg-secondary/50 rounded p-2">
                Save the POI first, then you can activate a subscription package.
              </p>
            )}
          </div>

          <SheetFooter>
            <Button onClick={save} className="w-full">{editingId ? 'Save changes' : 'Create POI'}</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <BulkUploadDialog open={bulkOpen} onOpenChange={setBulkOpen} onDone={reload} />
    </div>
  );
};

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-medium text-muted-foreground">{label}</label>
    {children}
  </div>
);

/* ---------- Reviews ---------- */
const ReviewsView = ({ reviews, reload }: { reviews: ReviewRow[]; reload: () => void }) => {
  const remove = async (id: string) => {
    if (!confirm('Delete this review?')) return;
    const { error } = await supabase.from('poi_reviews').delete().eq('id', id);
    if (error) return toast.error(error.message);
    toast.success('Deleted');
    reload();
  };
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-display font-bold tracking-tight">Reviews</h1>
        <p className="text-sm text-muted-foreground">User-submitted POI reviews.</p>
      </div>
      <div className="surface-1 border hairline rounded-xl overflow-hidden shadow-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>POI</TableHead>
              <TableHead>City</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Body</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reviews.length === 0 && (
              <TableRow><TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-12">No reviews yet.</TableCell></TableRow>
            )}
            {reviews.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{r.poi_name}</TableCell>
                <TableCell className="text-muted-foreground">{r.city || '—'}</TableCell>
                <TableCell><span className="inline-flex items-center gap-0.5"><Star className="w-3 h-3 fill-accent text-accent" />{r.rating}</span></TableCell>
                <TableCell className="text-xs text-muted-foreground max-w-xs truncate">{r.body || '—'}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon" onClick={() => remove(r.id)} className="text-muted-foreground hover:text-destructive">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

/* ---------- Users ---------- */
const UsersView = ({ users, reload }: { users: ProfileRow[]; reload: () => void }) => {
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'user'>('all');

  const filtered = useMemo(() => users.filter((u) => {
    if (roleFilter === 'admin' && !u.is_admin) return false;
    if (roleFilter === 'user' && u.is_admin) return false;
    if (q && !(u.display_name || '').toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }), [users, q, roleFilter]);

  const toggle = async (r: ProfileRow) => {
    if (r.is_admin) {
      const { error } = await supabase.from('user_roles').delete().eq('user_id', r.user_id).eq('role', 'admin');
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from('user_roles').insert({ user_id: r.user_id, role: 'admin' } as any);
      if (error) return toast.error(error.message);
    }
    reload();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-display font-bold tracking-tight">Users</h1>
        <p className="text-sm text-muted-foreground">People exploring with ROUTTE.</p>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search users…" className="pl-9 h-9" />
        </div>
        <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as any)}>
          <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All roles</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="user">User</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground font-mono-data ml-auto">{filtered.length} / {users.length}</span>
      </div>

      <div className="surface-1 border hairline rounded-xl overflow-hidden shadow-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>ID</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow><TableCell colSpan={4} className="text-center text-xs text-muted-foreground py-12">No users match.</TableCell></TableRow>
            )}
            {filtered.map((u) => (
              <TableRow key={u.user_id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Avatar className="w-7 h-7"><AvatarFallback className="text-[10px]">{(u.display_name || 'U').slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                    <span className="text-sm font-medium">{u.display_name || 'Unnamed'}</span>
                  </div>
                </TableCell>
                <TableCell className="font-mono-data text-[10px] text-muted-foreground">{u.user_id.slice(0, 8)}…</TableCell>
                <TableCell>{u.is_admin ? <Badge>Admin</Badge> : <Badge variant="secondary">User</Badge>}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" onClick={() => toggle(u)}>{u.is_admin ? 'Revoke admin' : 'Make admin'}</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

export default Admin;
