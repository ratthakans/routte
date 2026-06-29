# Add filters in Explore + inline interest editor in You

## 1. Explore filter bar

Add a horizontal scrollable filter row between the tabs and the grid in `src/pages/Explore.tsx`.

**Filters (sticky, applied client-side to `filtered`):**
- **Interest chips** — multi-select using `ALL_INTERESTS` (Art, Food, Nature…). Matches against `p.primaryType` / `p.category` / `p.imageQuery` via a keyword map (e.g. `food → restaurant|cafe|street_food`, `nature → park|garden|viewpoint`, `temple → temple|wat|shrine`, etc.). Pre-selected from user's stored `interests` on first open.
- **Min rating** — chip toggle: `4.0+` / `4.5+`
- **Open now** — derives from `openingHours` if present (best-effort: hide if field missing)
- **Price** — `$` / `$$` / `$$$` from `priceLevel`
- **Sort dropdown** — Trending (default: rating × log(reviews)), Nearest (uses `distanceLabel` source), Top-rated

**UI pattern:**
- Single horizontal scroll row of pill chips, gradient-accent selected state (existing `motion.span layoutId` pattern).
- Active filter count badge on a leading "Filters" pill that opens a bottom sheet (`items-end md:items-center` per project convention) for full multi-select + sort.
- "Clear all" appears when ≥1 filter active. Result count chip updates live.
- Persist last filter set in `localStorage` (`routte-explore-filters`).

**State additions to Explore:**
```
const [interestFilter, setInterestFilter] = useState<string[]>([]);
const [minRating, setMinRating] = useState<0|4|4.5>(0);
const [openNow, setOpenNow] = useState(false);
const [priceFilter, setPriceFilter] = useState<string[]>([]);
const [sortBy, setSortBy] = useState<'trending'|'nearest'|'rating'>('trending');
```

Apply after the existing `query` filter, before pagination. Reset `visibleCount` when any filter changes.

## 2. Inline interest editor in Profile (You)

Currently Profile shows a single "Preferences" CTA that opens `/preferences`. Add a quick-edit row above it.

**In `src/pages/Profile.tsx`:**
- New section "Your interests" under the hero, above the Preferences card.
- Renders 6 most-relevant interest chips inline (selected ones first, then the rest), with a "+N more" pill that opens the existing `InterestsSheet` (already imported, `editingInterests` state already exists).
- Tap a chip = toggle via `setInterests(...)`. Already auto-syncs to Supabase via the existing debounced `useEffect` on `storedInterests`.
- Visual: same gradient-accent selected pattern as elsewhere.
- Keep the existing Preferences CTA below (still routes to `/preferences` for mood/transport/energy/etc.).

## Technical notes

- No backend or schema changes — purely frontend.
- Re-use `ALL_INTERESTS` from `src/components/InterestsSheet.tsx`.
- Keyword map added as a small const inside Explore (or `src/lib/interestMatch.ts` if cleaner).
- Filter sheet follows the bottom-sheet pattern from `InterestsSheet`.
- i18n keys added under `explore.filters.*` in `src/i18n/locales/{en,th}.json`.

## Files touched

- `src/pages/Explore.tsx` — filter bar + sheet + apply logic
- `src/pages/Profile.tsx` — inline interest chips section
- `src/lib/interestMatch.ts` (new, small helper)
- `src/i18n/locales/en.json`, `src/i18n/locales/th.json` — strings
