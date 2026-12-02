// Route Recap Card — 1080×1920 PNG (IG Story) drawn on a canvas: the Vibe name
// and four stamps, one per stop. Stamps for unredeemed stops are drawn hollow.
import type { PassRoute } from '@/lib/pass';

export const RECAP_W = 1080;
export const RECAP_H = 1920;

export interface RecapLabels { vibe: string; tagline: string; stamp: string; open: string; dateLine: string; site: string }

const ACCENT = '#f97316';
const ACCENT_GLOW = '#fb923c';
const BG = '#0b0e14';
const FG = '#f1f3f5';
const MUTED = 'rgba(241,243,245,0.62)';

const wrap = (ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] => {
  // Thai has no spaces: fall back to per-character wrapping when a "word" is too wide.
  const tokens = text.includes(' ') ? text.split(' ').map((w, i, a) => (i < a.length - 1 ? `${w} ` : w)) : Array.from(text);
  const lines: string[] = [];
  let line = '';
  for (const tok of tokens) {
    if (ctx.measureText(line + tok).width > maxW && line) { lines.push(line.trimEnd()); line = tok; } else line += tok;
  }
  if (line) lines.push(line.trimEnd());
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    cut[maxLines - 1] = `${cut[maxLines - 1].replace(/.{1}$/, '')}…`;
    return cut;
  }
  return lines;
};

export async function renderRecap(route: PassRoute, labels: RecapLabels): Promise<Blob> {
  try { await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]); } catch { /* fonts are best-effort */ }
  const c = document.createElement('canvas');
  c.width = RECAP_W; c.height = RECAP_H;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('canvas');

  // Background: deep night, one warm glow, a faint grid of "street lines".
  ctx.fillStyle = BG; ctx.fillRect(0, 0, RECAP_W, RECAP_H);
  const glow = ctx.createRadialGradient(RECAP_W * 0.8, 260, 0, RECAP_W * 0.8, 260, 900);
  glow.addColorStop(0, 'rgba(249,115,22,0.38)'); glow.addColorStop(1, 'rgba(249,115,22,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, RECAP_W, RECAP_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.045)'; ctx.lineWidth = 2;
  for (let x = -RECAP_H; x < RECAP_W; x += 90) { ctx.beginPath(); ctx.moveTo(x, RECAP_H); ctx.lineTo(x + RECAP_H, 0); ctx.stroke(); }

  const display = "'Space Grotesk','Anuphan',system-ui,sans-serif";
  const mono = "'IBM Plex Mono','Anuphan',ui-monospace,monospace";
  ctx.textBaseline = 'alphabetic';

  // Header
  ctx.fillStyle = FG; ctx.font = `500 44px 'Unbounded',${display}`;
  ctx.fillText('ROUTTE', 90, 150);
  ctx.fillStyle = ACCENT; ctx.font = `600 30px ${mono}`;
  ctx.fillText(`${route.city.toUpperCase()} · ${route.area.toUpperCase()}`, 90, 250);

  // Vibe name — the hero line
  ctx.fillStyle = FG; ctx.font = `700 118px ${display}`;
  const vibeLines = wrap(ctx, labels.vibe, RECAP_W - 180, 3);
  let y = 400;
  vibeLines.forEach((l) => { ctx.fillText(l, 90, y); y += 130; });
  ctx.fillStyle = MUTED; ctx.font = `400 42px ${display}`;
  wrap(ctx, labels.tagline, RECAP_W - 180, 2).forEach((l) => { ctx.fillText(l, 90, y + 20); y += 58; });

  // Stamps: 2×2 grid of circles
  const stops = route.stops.slice(0, 4);
  const top = y + 70;
  const cell = 450; const r = 130;
  stops.forEach((s, i) => {
    const col = i % 2; const row = Math.floor(i / 2);
    const cx = 90 + cell / 2 + col * (cell + 0) + (col ? 0 : 0);
    const cy = top + r + row * 420;
    const done = !!s.redeemedAt;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(((i % 2 ? 1 : -1) * 6 + i * 2) * Math.PI / 180);
    if (done) {
      const g = ctx.createLinearGradient(-r, -r, r, r); g.addColorStop(0, ACCENT); g.addColorStop(1, ACCENT_GLOW);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(11,14,20,0.55)'; ctx.lineWidth = 4; ctx.setLineDash([3, 14]); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, r - 20, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = BG; ctx.lineWidth = 16; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-52, 4); ctx.lineTo(-14, 44); ctx.lineTo(56, -40); ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 5; ctx.setLineDash([14, 14]);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = MUTED; ctx.font = `700 90px ${display}`; ctx.textAlign = 'center';
      ctx.fillText(String(s.position), 0, 32);
    }
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = done ? ACCENT : MUTED; ctx.font = `600 26px ${mono}`;
    ctx.fillText(`${String(s.position).padStart(2, '0')} · ${s.timeSlot}`, cx, cy + r + 52);
    ctx.fillStyle = done ? FG : MUTED; ctx.font = `600 34px ${display}`;
    wrap(ctx, s.placeName || s.title, cell - 30, 2).forEach((l, k) => ctx.fillText(l, cx, cy + r + 98 + k * 42));
    ctx.textAlign = 'left';
  });

  // Footer
  const done = stops.filter((s) => s.redeemedAt).length;
  ctx.fillStyle = FG; ctx.font = `700 64px ${display}`;
  ctx.fillText(`${done}/${stops.length} ${labels.stamp}`, 90, RECAP_H - 215);
  ctx.fillStyle = MUTED; ctx.font = `400 34px ${mono}`;
  ctx.fillText(labels.dateLine, 90, RECAP_H - 155);
  ctx.fillStyle = ACCENT; ctx.font = `600 36px ${mono}`;
  ctx.fillText(labels.site, 90, RECAP_H - 95);

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
}
