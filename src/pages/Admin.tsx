import { Fragment, useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AdminShell from '@/components/AdminShell';
import {
  LayoutDashboard, MapPin, Users, ShieldOff, Loader2, Plus, Search, Trash2,
  ArrowLeft, ExternalLink, Upload, Edit, Star, MessageSquare, FileUp, BarChart3, Inbox, Activity, Info, Tag, TrendingUp,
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
import { fetchAll } from '@/lib/fetchAll';
import {
  layersOf, layerCount, isRouteReady, LAYERS, LAYER_COUNT, hasExperienceColumns,
  EXPERIENCE_MOODS, BEST_TIMES, SUGGESTED_FOR, GOOD_FOR, NOISE,
} from '@/lib/experience';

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
  claimed_by?: string | null;
  // Experience Object layers (present once the experience-network migration is applied)
  story?: string | null;
  story_source?: string | null;
  host_name?: string | null;
  host_role?: string | null;
  since_year?: number | null;
  moods?: string[] | null;
  pairs_with?: string[] | null;
  // Experience v2
  best_moment?: string | null;
  good_for?: string[] | null;
  order_this?: string | null;
  insider_tip?: string | null;
  avoid_when?: string | null;
  noise?: string | null;
  price_per_person?: number | null;
  curation_status?: string | null;
  source?: string | null;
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

const isSection = (v: string | null): v is Section =>
  v === 'overview' || v === 'pois' || v === 'users' || v === 'reviews';

const Admin = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [section, setSectionState] = useState<Section>(() => {
    const tab = searchParams.get('tab');
    return isSection(tab) ? tab : 'overview';
  });
  const setSection = (s: Section) => {
    setSectionState(s);
    setSearchParams({ tab: s }, { replace: true });
  };
  const [authChecking, setAuthChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [pois, setPois] = useState<POI[]>([]);
  const [users, setUsers] = useState<ProfileRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewsHasMore, setReviewsHasMore] = useState(false);
  const [reviewsLoadingMore, setReviewsLoadingMore] = useState(false);
  const [poiStoryPreset, setPoiStoryPreset] = useState<'missing' | null>(null);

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
      setSelfId(sessionRes.session.user.id);
      setIsAdmin(admin);
      setAuthChecking(false);
    };
    const { data: sub } = supabase.auth.onAuthStateChange(() => { check(); });
    check();
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, [navigate]);

  // Paged: PostgREST stops at 1000 rows whatever the query asks for, and the
  // POI table and user list are both past that — the overview counts and the
  // lists were silently truncated.
  const loadPois = async () => {
    const { data, error } = await fetchAll(() =>
      supabase.from('pois').select('*').order('created_at', { ascending: false }).order('id'));
    if (error) toast.error(error.message);
    setPois((data as any) || []);
  };
  const loadUsers = async () => {
    const [{ data: profiles, error }, { data: roles }] = await Promise.all([
      fetchAll(() => supabase.from('profiles').select('user_id, display_name, created_at').order('user_id')),
      fetchAll(() => supabase.from('user_roles').select('user_id, role').order('user_id').order('role')),
    ]);
    if (error) toast.error(error.message);
    const adminSet = new Set((roles || []).filter((r: any) => r.role === 'admin').map((r: any) => r.user_id));
    setUsers(((profiles as any) || []).map((p: any) => ({ ...p, is_admin: adminSet.has(p.user_id) })));
  };
  const REVIEWS_PAGE = 200;
  const loadReviews = async () => {
    const { data, error } = await supabase
      .from('poi_reviews')
      .select('id, user_id, poi_name, city, rating, body, created_at')
      .order('created_at', { ascending: false })
      .range(0, REVIEWS_PAGE - 1);
    if (error) toast.error(error.message);
    const rows: ReviewRow[] = (data as any) || [];
    setReviews(rows);
    setReviewsHasMore(rows.length === REVIEWS_PAGE);
  };
  const loadMoreReviews = async () => {
    setReviewsLoadingMore(true);
    const from = reviews.length;
    const { data, error } = await supabase
      .from('poi_reviews')
      .select('id, user_id, poi_name, city, rating, body, created_at')
      .order('created_at', { ascending: false })
      .range(from, from + REVIEWS_PAGE - 1);
    setReviewsLoadingMore(false);
    if (error) return toast.error(error.message);
    const rows: ReviewRow[] = (data as any) || [];
    setReviews((prev) => [...prev, ...rows]);
    setReviewsHasMore(rows.length === REVIEWS_PAGE);
  };

  useEffect(() => {
    if (isAdmin) {
      setLoading(true);
      Promise.all([loadPois(), loadUsers(), loadReviews()]).finally(() => setLoading(false));
    }
  }, [isAdmin]);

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
          <Button variant="outline" onClick={async () => { await supabase.auth.signOut(); navigate('/admin/login', { replace: true }); }}>Sign out</Button>
          <Button onClick={async () => { await supabase.auth.signOut(); navigate('/admin/login', { replace: true }); }}>Switch account</Button>
        </div>
      </div>
    );
  }

  return (
    <AdminShell>
      {/* Dashboard sub-views — the rest of the admin lives in the shared sidebar */}
      <div className="flex gap-1 mb-5 border-b hairline overflow-x-auto">
        {sectionItems.map((it) => (
          <button
            key={it.id}
            onClick={() => setSection(it.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono-data uppercase tracking-[0.18em] whitespace-nowrap border-b-2 -mb-px transition-colors ${
              section === it.id ? 'text-accent border-accent' : 'text-muted-foreground border-transparent hover:text-foreground'
            }`}
          >
            <it.icon className="w-3.5 h-3.5" /> {it.label}
          </button>
        ))}
      </div>

      {section === 'overview' && (
        <Overview pois={pois} users={users} reviews={reviews}
          onJump={(s, preset) => { if (preset) setPoiStoryPreset(preset); setSection(s); }} />
      )}
      {section === 'pois' && (
        <POIsView pois={pois} reload={loadPois} loading={loading}
          storyPreset={poiStoryPreset} onStoryPresetApplied={() => setPoiStoryPreset(null)} />
      )}
      {section === 'reviews' && (
        <ReviewsView reviews={reviews} reload={loadReviews} loading={loading}
          hasMore={reviewsHasMore} loadingMore={reviewsLoadingMore} onLoadMore={loadMoreReviews} />
      )}
      {section === 'users' && <UsersView users={users} reload={loadUsers} loading={loading} selfId={selfId} />}
    </AdminShell>
  );
};

// The launch city and the curation target the whole October runs against:
// 300 places that know why, when and for whom — not 300 pins.
const LAUNCH_CITY = 'Chiang Mai';
const FIRST_300 = 300;
const LAUNCH_DATE = new Date('2026-11-07T00:00:00+07:00');

const Overview = ({ pois, users, reviews, onJump }: { pois: POI[]; users: ProfileRow[]; reviews: ReviewRow[]; onJump: (s: Section, preset?: 'missing') => void }) => {
  const navigate = useNavigate();
  const expCols = hasExperienceColumns(pois);
  const city = pois.filter((p) => p.is_active && (p.city || '').toLowerCase().startsWith(LAUNCH_CITY.toLowerCase()));
  const ready = city.filter(isRouteReady).length;
  const remaining = Math.max(0, FIRST_300 - ready);
  const daysLeft = Math.max(1, Math.ceil((LAUNCH_DATE.getTime() - Date.now()) / 86_400_000));
  const perDay = Math.ceil(remaining / daysLeft);
  const coverage = LAYERS.map((layer) => ({
    layer,
    n: city.filter((p) => layersOf(p)[layer]).length,
  }));
  const missingStory = city.filter((p) => !layersOf(p).story).length;
  const candidates = pois.filter((p) => p.curation_status === 'candidate' && (p.city || '').toLowerCase().startsWith(LAUNCH_CITY.toLowerCase())).length;
  const stats = [
    { label: 'Active POIs (all cities)', value: pois.filter((p) => p.is_active).length, hint: `${pois.length} total`, jump: 'pois' as Section },
    { label: `${LAUNCH_CITY} · no story yet`, value: missingStory, hint: 'Click to curate', jump: 'pois' as Section, preset: 'missing' as const },
    { label: 'Users', value: users.length, hint: `${users.filter((u) => u.is_admin).length} admin`, jump: 'users' as Section },
    { label: 'Reviews', value: reviews.length, hint: 'Loaded', jump: 'reviews' as Section },
  ];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold tracking-tight">The First 300</h1>
        <p className="text-sm text-muted-foreground">
          {LAUNCH_CITY} places that are ready to route on — they know where, why and when. Handpicked to teach Routte what the city really feels like.
        </p>
      </div>

      {!expCols && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <strong>Story layers can't be saved yet.</strong> Apply <code>supabase/migrations/20260923120000_experience_network.sql</code> —
          until then POIs have no story, host or mood columns, and nothing below can move.
        </div>
      )}

      <div className="surface-1 border hairline rounded-xl p-5 shadow-card">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">Route-ready in {LAUNCH_CITY}</p>
            <p className="text-4xl font-display font-bold mt-1"><span className="text-accent">{ready}</span><span className="text-muted-foreground text-2xl"> / {FIRST_300}</span></p>
          </div>
          <p className="text-sm text-muted-foreground">
            {remaining === 0
              ? 'Target reached.'
              : <>Curate <strong className="text-foreground">{perDay} a day</strong> to reach {FIRST_300} by 7 Nov ({daysLeft} days).</>}
          </p>
        </div>
        <div className="mt-3 h-2.5 rounded-full bg-secondary overflow-hidden">
          <div className="h-full bg-gradient-accent" style={{ width: `${Math.min(100, (ready / FIRST_300) * 100)}%` }} />
        </div>

        <div className="mt-5 grid grid-cols-2 md:grid-cols-7 gap-3">
          {coverage.map(({ layer, n }) => (
            <div key={layer}>
              <div className="flex items-baseline justify-between">
                <span className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">{layer}</span>
                <span className="text-xs font-mono-data">{n}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                <div className="h-full bg-accent/70" style={{ width: `${city.length ? (n / city.length) * 100 : 0}%` }} />
              </div>
            </div>
          ))}
        </div>
        {candidates > 0 && (
          <button onClick={() => navigate('/admin/curate')} className="mt-4 w-full rounded-lg border hairline px-3 py-2 text-left text-sm hover:border-accent/40">
            <strong>{candidates} candidates</strong> from OpenStreetMap are waiting for a visit → open the Field kit
          </button>
        )}
        <p className="mt-3 text-[11px] text-muted-foreground">
          Out of {city.length} active {LAUNCH_CITY} POIs. Route-ready = place + story + best time. {LAYER_COUNT} layers make a full Experience Object.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map((s) => (
          <button key={s.label}
            onClick={() => onJump(s.jump, s.preset)}
            className="text-left surface-1 border hairline rounded-xl p-4 shadow-card hover:border-accent/40">
            <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">{s.label}</p>
            <p className="text-3xl font-display font-bold mt-1">{s.value}</p>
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

const POIsView = ({ pois, reload, loading, storyPreset, onStoryPresetApplied }: {
  pois: POI[]; reload: () => void; loading: boolean;
  storyPreset: 'missing' | null; onStoryPresetApplied: () => void;
}) => {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'public' | 'commercial'>('all');
  const [storyFilter, setStoryFilter] = useState<'all' | 'missing' | 'has' | 'ready'>('all');
  const expCols = hasExperienceColumns(pois);
  const v2Cols = pois.some((p) => 'good_for' in p);

  useEffect(() => {
    if (storyPreset) {
      setStoryFilter(storyPreset);
      onStoryPresetApplied();
    }
  }, [storyPreset]);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<POI>>(EMPTY_FORM);
  const [highlightInput, setHighlightInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => pois.filter((p) => {
    if (typeFilter !== 'all' && p.type !== typeFilter) return false;
    if (q && !`${p.name} ${p.city} ${p.category}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (storyFilter === 'missing' && layersOf(p).story) return false;
    if (storyFilter === 'has' && !layersOf(p).story) return false;
    if (storyFilter === 'ready' && !isRouteReady(p)) return false;
    return true;
  }), [pois, q, typeFilter, storyFilter]);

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
    // Only write the Experience Object columns when the database has them —
    // naming a missing column fails the whole save.
    if (expCols) {
      const story = (form.story || '').trim();
      const prev = editingId ? pois.find((p) => p.id === editingId) : undefined;
      const storyChanged = story !== (prev?.story || '').trim();
      Object.assign(payload, {
        story: story || null,
        // A curator's edit makes it the curator's story; an untouched venue
        // story keeps its source.
        story_source: story ? (storyChanged ? 'curator' : (prev?.story_source || 'curator')) : null,
        host_name: form.host_name?.trim() || null,
        host_role: form.host_role?.trim() || null,
        since_year: form.since_year || null,
        moods: form.moods || [],
        pairs_with: form.pairs_with || [],
        ...(storyChanged ? { story_updated_at: new Date().toISOString() } : {}),
      });
      // v2 experience fields (good_for, the moment, tips…) are written whenever
      // the table has them — judged from the loaded rows' schema, not from the
      // form, because a new POI's form never carries good_for until a chip is
      // picked, which silently dropped every other v2 field on create.
      if (v2Cols) {
        Object.assign(payload, {
          best_moment: form.best_moment?.trim() || null,
          good_for: form.good_for || [],
          order_this: form.order_this?.trim() || null,
          insider_tip: form.insider_tip?.trim() || null,
          avoid_when: form.avoid_when?.trim() || null,
          noise: form.noise || null,
          price_per_person: form.price_per_person || null,
        });
      }
    }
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
          <p className="text-sm text-muted-foreground">Manage the places Routte can pick from.</p>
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
        <Select value={storyFilter} onValueChange={(v) => setStoryFilter(v as any)}>
          <SelectTrigger className="w-44 h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All stories</SelectItem>
            <SelectItem value="missing">No story yet</SelectItem>
            <SelectItem value="has">Has a story</SelectItem>
            <SelectItem value="ready">Route-ready</SelectItem>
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
              <TableHead>Story</TableHead>
              <TableHead>Layers</TableHead>
              <TableHead>Active</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <SkeletonRows colSpan={7} />}
            {!loading && filtered.length === 0 && (
              <TableRow><TableCell colSpan={7} className="text-center text-xs text-muted-foreground py-12">No POIs match. Click <strong>New POI</strong> or <strong>Bulk upload</strong>.</TableCell></TableRow>
            )}
            {filtered.map((p) => {
              const status = p.is_active
                ? { label: 'Active', cls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' }
                : { label: 'Inactive', cls: 'bg-muted text-muted-foreground border-border' };
              const layers = layerCount(p);
              const ready = isRouteReady(p);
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
                    {p.story
                      ? <Badge variant={ready ? 'default' : 'secondary'} className="text-[10px]">{ready ? 'Route-ready' : (p.story_source || 'story')}</Badge>
                      : <span className="text-muted-foreground text-xs">—</span>}
                  </TableCell>
                  <TableCell className="text-xs font-mono-data text-muted-foreground">{layers}/{LAYER_COUNT}</TableCell>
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
                    <Button variant="ghost" size="icon" title="Partner stats" onClick={() => navigate(`/admin/poi/${p.id}`)}>
                      <BarChart3 className="w-4 h-4" />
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
            <SheetDescription>Curate what Routte knows about this place — where, why, when and for whom.</SheetDescription>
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
            <Field label="Tags (used for mood matching)">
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

            {/* Experience Object — the layers Routte routes on. No paid tier
                lives here any more: nothing a venue can buy reaches the ranking. */}
            <div className="pt-2 border-t hairline space-y-3">
              <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">
                Experience · {layerCount(form)}/{LAYER_COUNT} layers{isRouteReady(form) ? ' · route-ready' : ''}
              </p>
              {expCols ? (
                <>
                  <Field label="Story — why someone should experience this. True, specific, no marketing words.">
                    <Textarea value={form.story || ''} onChange={(e) => setForm({ ...form, story: e.target.value })} rows={4} maxLength={1200}
                      placeholder="Third-generation potter; the kiln behind the shop still fires every Thursday…" />
                    {form.story_source && <p className="text-[10px] text-muted-foreground">Source: {form.story_source}</p>}
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Host name"><Input value={form.host_name || ''} onChange={(e) => setForm({ ...form, host_name: e.target.value })} placeholder="Pa Noi" /></Field>
                    <Field label="Host role"><Input value={form.host_role || ''} onChange={(e) => setForm({ ...form, host_role: e.target.value })} placeholder="owner, chef…" /></Field>
                  </div>
                  <Field label="Since (year, CE)">
                    <Input type="number" value={form.since_year ?? ''} onChange={(e) => setForm({ ...form, since_year: parseInt(e.target.value) || null })} placeholder="1967" />
                  </Field>
                  <Field label="Good for">
                    <ChipPicker options={GOOD_FOR} value={form.good_for || []} max={4} onChange={(good_for) => setForm({ ...form, good_for })} />
                  </Field>
                  <Field label="The moment (when it's at its best)"><Input value={form.best_moment || ''} maxLength={200} onChange={(e) => setForm({ ...form, best_moment: e.target.value })} /></Field>
                  <Field label="Order / do this"><Input value={form.order_this || ''} maxLength={200} onChange={(e) => setForm({ ...form, order_this: e.target.value })} /></Field>
                  <Field label="Insider tip"><Input value={form.insider_tip || ''} maxLength={280} onChange={(e) => setForm({ ...form, insider_tip: e.target.value })} /></Field>
                  <Field label="Stay away when"><Input value={form.avoid_when || ''} maxLength={200} onChange={(e) => setForm({ ...form, avoid_when: e.target.value })} /></Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Noise"><ChipPicker options={NOISE} value={form.noise ? [form.noise] : []} max={1} onChange={(v) => setForm({ ...form, noise: v[0] || null })} /></Field>
                    <Field label="฿ per person"><Input type="number" value={form.price_per_person ?? ''} onChange={(e) => setForm({ ...form, price_per_person: parseInt(e.target.value) || null })} /></Field>
                  </div>
                  <Field label="Moods (up to 3)">
                    <ChipPicker options={EXPERIENCE_MOODS} value={form.moods || []} max={3} onChange={(moods) => setForm({ ...form, moods })} />
                  </Field>
                  <Field label="Go next — places that pair with this one">
                    <Select value="" onValueChange={(id) => setForm({ ...form, pairs_with: [...new Set([...(form.pairs_with || []), id])].slice(0, 4) })}>
                      <SelectTrigger><SelectValue placeholder="Add a place in the same city…" /></SelectTrigger>
                      <SelectContent>
                        {pois.filter((p) => p.id !== editingId && p.is_active && (p.city || '').split(',')[0] === (form.city || '').split(',')[0])
                          .slice(0, 200).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {(form.pairs_with || []).map((id) => (
                        <span key={id} className="px-2 py-0.5 rounded-full bg-secondary text-[10px] inline-flex items-center gap-1">
                          {pois.find((p) => p.id === id)?.name || id.slice(0, 8)}
                          <button onClick={() => setForm({ ...form, pairs_with: (form.pairs_with || []).filter((x) => x !== id) })} className="hover:text-destructive">×</button>
                        </span>
                      ))}
                    </div>
                  </Field>
                </>
              ) : (
                <p className="text-[11px] bg-amber-500/10 rounded p-2">Apply the experience-network migration to edit the story, host, moods and pairings.</p>
              )}
              <Field label="Best time (up to 2)">
                <ChipPicker options={BEST_TIMES} value={form.best_time || []} max={2} onChange={(best_time) => setForm({ ...form, best_time })} />
              </Field>
              <Field label="Good for">
                <ChipPicker options={SUGGESTED_FOR} value={form.suggested_for || []} max={4} onChange={(suggested_for) => setForm({ ...form, suggested_for })} />
              </Field>
            </div>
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

const ChipPicker = ({ options, value, max, onChange }: {
  options: readonly string[]; value: string[]; max: number; onChange: (v: string[]) => void;
}) => (
  <div className="flex flex-wrap gap-1.5">
    {options.map((o) => {
      const on = value.includes(o);
      return (
        <button key={o} type="button"
          onClick={() => onChange(on ? value.filter((x) => x !== o) : value.length >= max ? value : [...value, o])}
          className={`px-2.5 py-1 rounded-full text-[11px] border transition-colors ${on ? 'bg-accent text-accent-foreground border-transparent' : 'hairline text-muted-foreground hover:text-foreground'}`}>
          {o}
        </button>
      );
    })}
  </div>
);

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-medium text-muted-foreground">{label}</label>
    {children}
  </div>
);

const SkeletonRows = ({ colSpan }: { colSpan: number }) => (
  <>
    {Array.from({ length: 5 }).map((_, i) => (
      <TableRow key={i}>
        <TableCell colSpan={colSpan}>
          <div className="animate-pulse bg-card rounded h-6 w-full" />
        </TableCell>
      </TableRow>
    ))}
  </>
);

/* ---------- Reviews ---------- */
const ReviewsView = ({ reviews, reload, loading, hasMore, loadingMore, onLoadMore }: {
  reviews: ReviewRow[]; reload: () => void; loading: boolean;
  hasMore: boolean; loadingMore: boolean; onLoadMore: () => void;
}) => {
  // Auto-load on scroll — the sentinel at the list end fetches the next page.
  // IO + passive scroll fallback (IO can be throttled), re-armed per page.
  const autoLoadRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = autoLoadRef.current;
    if (!el || !hasMore || loadingMore) return;
    let fired = false;
    const grow = () => { if (!fired) { fired = true; onLoadMore(); } };
    const onScroll = () => { if (el.getBoundingClientRect().top < window.innerHeight + 400) grow(); };
    const io = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting) grow(); },
      { rootMargin: '400px 0px' },
    );
    io.observe(el);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [hasMore, loadingMore, onLoadMore]);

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
            {loading && <SkeletonRows colSpan={5} />}
            {!loading && reviews.length === 0 && (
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
      {hasMore && (
        <div ref={autoLoadRef} className="flex justify-center py-2">
          <span className="inline-flex items-center gap-2 text-[11px] text-muted-foreground">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading more…
          </span>
        </div>
      )}
    </div>
  );
};

/* ---------- Users ---------- */
const UsersView = ({ users, reload, loading, selfId }: { users: ProfileRow[]; reload: () => void; loading: boolean; selfId: string | null }) => {
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'user'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, any>>({});
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);

  const filtered = useMemo(() => users.filter((u) => {
    if (roleFilter === 'admin' && !u.is_admin) return false;
    if (roleFilter === 'user' && u.is_admin) return false;
    if (q && !(u.display_name || '').toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }), [users, q, roleFilter]);

  const toggle = async (r: ProfileRow) => {
    if (r.is_admin) {
      if (selfId && r.user_id === selfId) return toast.error('You cannot revoke your own admin role');
      if (!confirm(`Revoke admin from ${r.display_name || 'this user'}?`)) return;
      const { error } = await supabase.from('user_roles').delete().eq('user_id', r.user_id).eq('role', 'admin');
      if (error) return toast.error(error.message);
    } else {
      // Profiles carry no email client-side, so name the user by display name
      // and id — enough to catch a click on the wrong row.
      const who = `${r.display_name || 'Unnamed user'} (${r.user_id.slice(0, 8)})`;
      if (!confirm(`Make ${who} an admin? They will get full back-office access.`)) return;
      const { error } = await supabase.from('user_roles').insert({ user_id: r.user_id, role: 'admin' } as any);
      if (error) return toast.error(error.message);
    }
    reload();
  };

  const toggleDetail = async (userId: string) => {
    if (expandedId === userId) { setExpandedId(null); return; }
    setExpandedId(userId);
    if (details[userId] !== undefined) return;
    setDetailLoadingId(userId);
    const { data, error } = await (supabase.rpc as any)('admin_user_detail', { _user_id: userId });
    setDetailLoadingId(null);
    if (error) return toast.error(error.message);
    setDetails((prev) => ({ ...prev, [userId]: Array.isArray(data) ? data[0] ?? null : data }));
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
            {loading && <SkeletonRows colSpan={4} />}
            {!loading && filtered.length === 0 && (
              <TableRow><TableCell colSpan={4} className="text-center text-xs text-muted-foreground py-12">No users match.</TableCell></TableRow>
            )}
            {filtered.map((u) => {
              const d = details[u.user_id];
              return (
                <Fragment key={u.user_id}>
                  <TableRow className="cursor-pointer" onClick={() => toggleDetail(u.user_id)}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar className="w-7 h-7"><AvatarFallback className="text-[10px]">{(u.display_name || 'U').slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                        <span className="text-sm font-medium">{u.display_name || 'Unnamed'}</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono-data text-[10px] text-muted-foreground">{u.user_id.slice(0, 8)}…</TableCell>
                    <TableCell>{u.is_admin ? <Badge>Admin</Badge> : <Badge variant="secondary">User</Badge>}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" title="User activity" onClick={(e) => { e.stopPropagation(); toggleDetail(u.user_id); }}>
                        <Info className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); toggle(u); }}>{u.is_admin ? 'Revoke admin' : 'Make admin'}</Button>
                    </TableCell>
                  </TableRow>
                  {expandedId === u.user_id && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={4} className="bg-secondary/30 py-3">
                        {detailLoadingId === u.user_id ? (
                          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading activity…
                          </span>
                        ) : d ? (
                          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
                            <span className="text-muted-foreground">Routes saved: <span className="text-foreground font-medium">{d.routes_saved ?? 0}</span></span>
                            <span className="text-muted-foreground">Reviews: <span className="text-foreground font-medium">{d.reviews ?? 0}</span></span>
                            <span className="text-muted-foreground">Picks: <span className="text-foreground font-medium">{d.picks ?? 0}</span></span>
                            <span className="text-muted-foreground">Wishlist: <span className="text-foreground font-medium">{d.wishlist ?? 0}</span></span>
                            <span className="text-muted-foreground">Events 30d: <span className="text-foreground font-medium">{d.events_30d ?? 0}</span></span>
                            <span className="text-muted-foreground">Last event: <span className="text-foreground font-medium">{d.last_event_at ? new Date(d.last_event_at).toLocaleDateString() : '—'}</span></span>
                            <span className="text-muted-foreground">Recent cities: <span className="text-foreground font-medium">{Array.isArray(d.recent_cities) && d.recent_cities.length ? d.recent_cities.join(', ') : '—'}</span></span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">No activity data.</span>
                        )}
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

export default Admin;
