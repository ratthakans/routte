import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useRouteStore } from '@/stores/useRouteStore';
import { ChevronLeft, MapPin, Navigation, QrCode } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getMemberPerks, type MemberPerk } from '@/lib/passport';
import { openExternal } from '@/lib/openExternal';
import { realLocation } from '@/lib/cities';
import { usePassportQR } from '@/components/PassportQRProvider';
import { track } from '@/lib/analytics';

// A real, zero-cost map of every perk the member can use — Leaflet + OSM tiles,
// no API key, consistent with the app's "deep-link to Google Maps, don't pay
// for the SDK" stance. Custom HTML pins avoid Leaflet's broken bundler marker
// images entirely.
const pin = (accent = false) =>
  L.divIcon({
    className: '',
    html: `<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);
      background:${accent ? '#f97316' : '#111'};border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)">
      <div style="width:8px;height:8px;border-radius:50%;background:#fff;position:absolute;top:7px;left:7px"></div></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 24],
    popupAnchor: [0, -22],
  });

// Directions to the venue's own coordinates. A name search (the old link)
// answered with a list of nearby competitors, star ratings and all.
// Popups are HTML strings; strip what could open a tag or close an attribute.
const safe = (s: string) => s.replace(/[<>&"]/g, '');

const directions = (p: MemberPerk) =>
  `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;

export default function PerksMap() {
  const { t } = useTranslation();
  const { openQR } = usePassportQR();
  const navigate = useNavigate();
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [perks, setPerks] = useState<MemberPerk[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    track('perks_map_opened');
    // The member's city only — the whole network includes the App Review demo
    // venue, and a map of another city's perks is no use standing in this one.
    getMemberPerks(realLocation(useRouteStore.getState().lastLocation).split(',')[0].trim())
      .then((all) => setPerks(all.filter((p) => typeof p.lat === 'number' && typeof p.lng === 'number')))
      .catch(() => setPerks([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (loading || !mapEl.current || mapRef.current) return;

    const withGeo = perks;
    const first = withGeo[0];
    const center: [number, number] = first ? [first.lat!, first.lng!] : [18.7883, 98.9853]; // Chiang Mai, the open city

    // OpenStreetMap's tile policy requires the credit on the map itself.
    const map = L.map(mapEl.current, { zoomControl: false, attributionControl: true }).setView(center, 13);
    map.attributionControl.setPrefix(false);
    mapRef.current = map;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    // Leaflet caches container size at init; if that ran before layout settled
    // the tiles only fill a corner. Recompute once painted, and on any resize.
    // `disposed` because every one of these can outlive the map: leaving the
    // screen inside 250ms, or before the GPS answers, ran them against a map
    // already removed — and Leaflet throws a TypeError on that.
    let disposed = false;
    const fix = () => { if (!disposed) map.invalidateSize(); };
    const raf = requestAnimationFrame(fix);
    const settle = setTimeout(fix, 250);
    window.addEventListener('resize', fix);

    const bounds: [number, number][] = [];
    withGeo.forEach((p) => {
      const m = L.marker([p.lat!, p.lng!], { icon: pin(true) }).addTo(map);
      m.bindPopup(
        `<div style="font-family:system-ui;min-width:150px">
          <div style="font-weight:700;font-size:13px;margin-bottom:2px">${safe(p.poiName)}</div>
          <div style="font-size:11px;color:#666;margin-bottom:6px">${safe(p.valueDesc || p.title || t('perksMap.memberPerk'))}</div>
          <button type="button" data-directions="${directions(p)}"
            style="display:inline-block;font-size:11px;font-weight:700;color:#f97316;background:none;border:0;padding:0;cursor:pointer">${safe(t('perksMap.directions'))} ↗</button>
        </div>`,
        { closeButton: false },
      );
      m.on('popupopen', (e: any) => {
        track('perks_map_pin_tapped', { poi: p.poiName });
        // An <a target="_blank"> inside the popup is as dead as window.open in
        // this webview (see src/lib/openExternal.ts), and the popup is built as
        // an HTML string, so there is no React handler to hang this on.
        const el = e?.popup?.getElement()?.querySelector('[data-directions]') as HTMLElement | null;
        el?.addEventListener('click', () => {
          const url = el.getAttribute('data-directions');
          if (url) void openExternal(url);
        }, { once: true });
      });
      bounds.push([p.lat!, p.lng!]);
    });

    if (bounds.length > 1) map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15 });

    // Center on the member when we can — foreground, best-effort, non-blocking.
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        if (disposed) return;
        const here: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        L.marker(here, { icon: pin(false) }).addTo(map).bindPopup(safe(t('perksMap.youAreHere')));
        if (!bounds.length) map.setView(here, 14);
      },
      () => {},
      { enableHighAccuracy: false, timeout: 5000 },
    );

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      window.removeEventListener('resize', fix);
      map.remove();
      mapRef.current = null;
    };
    // `t` left out: a language switch must not tear the map down and rebuild it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, perks]);

  return (
    <div className="fixed inset-0 bg-background">
      <div ref={mapEl} className="absolute inset-0" />

      {/* Header — floats over the map, safe-area aware */}
      <div className="absolute top-0 left-0 right-0 z-[1000] flex items-center gap-3 px-4"
        style={{ paddingTop: 'calc(0.75rem + env(safe-area-inset-top))', paddingBottom: '0.75rem' }}>
        <button onClick={() => navigate(-1)} aria-label={t('common.back')}
          className="w-10 h-10 rounded-full surface-1 border hairline flex items-center justify-center text-foreground shadow-elevated">
          <ChevronLeft className="w-5 h-5" />
        </button>
        {/* The map of partner venues is the last screen you look at before you
            walk into one, so the code belongs here more than anywhere. */}
        <button
          onClick={() => openQR('perks_map')}
          aria-label={t('nav.qr')}
          className="order-last ml-auto h-10 px-4 rounded-full bg-gradient-accent text-accent-foreground text-xs font-bold flex items-center gap-1.5 shadow-elevated"
        >
          <QrCode className="w-4 h-4" /> {t('nav.qr')}
        </button>
        <div className="px-3 h-10 rounded-full surface-1 border hairline flex items-center gap-2 shadow-elevated">
          <MapPin className="w-4 h-4 text-accent" />
          <span className="text-sm font-bold text-foreground">
            {loading ? t('perksMap.loading') : t('perksMap.count', { count: perks.length })}
          </span>
        </div>
      </div>

      {!loading && perks.length === 0 && (
        <div className="absolute inset-0 z-[999] flex flex-col items-center justify-center gap-3 p-8 text-center pointer-events-none">
          <div className="w-14 h-14 rounded-2xl surface-1 border hairline flex items-center justify-center">
            <Navigation className="w-6 h-6 text-muted-foreground" />
          </div>
          <p className="text-sm text-muted-foreground max-w-[240px]">
            {t('perksMap.empty')}
          </p>
        </div>
      )}
    </div>
  );
}
