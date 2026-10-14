import { useId } from 'react';

export type ShieldShape = 'heater' | 'rounded' | 'pointed' | 'round';
export type ShieldFinish = 'enamel' | 'metal';
export type ShieldRim = 'gold' | 'silver' | 'bronze' | 'accent';

export interface ShieldDesign {
  shape: ShieldShape;
  color: string;
  finish: ShieldFinish;
  rim: ShieldRim;
  emblem: string;
}

export const DEFAULT_DESIGN: ShieldDesign = { shape: 'heater', color: '#f97316', finish: 'enamel', rim: 'gold', emblem: '🧭' };

const SHAPES: Record<ShieldShape, string> = {
  heater: 'M100 10 L188 44 V118 C188 178 150 212 100 230 C50 212 12 178 12 118 V44 Z',
  rounded: 'M100 12 Q186 12 186 64 V118 C186 176 150 210 100 228 C50 210 14 176 14 118 V64 Q14 12 100 12 Z',
  pointed: 'M100 8 L190 46 L174 132 L100 232 L26 132 L10 46 Z',
  round: 'M100 16 A84 84 0 1 1 99.9 16 Z',
};
const RIMS: Record<ShieldRim, [string, string, string]> = {
  gold: ['#fbe9a6', '#d9a422', '#7c5306'],
  silver: ['#f4f6f9', '#c4ccd6', '#6f7883'],
  bronze: ['#f0c69a', '#b3763f', '#63381a'],
  accent: ['#ffd6b0', '#f97316', '#9a3d10'],
};

const hx = (h: string): [number, number, number] => {
  h = h.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const toHex = (a: number[]) => '#' + a.map((v) => ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2)).join('');
const mix = (c: string, t: string, amt: number) => {
  const A = hx(c), B = hx(t);
  return toHex([A[0] + (B[0] - A[0]) * amt, A[1] + (B[1] - A[1]) * amt, A[2] + (B[2] - A[2]) * amt]);
};
const lighten = (c: string, a: number) => mix(c, '#ffffff', a);
const darken = (c: string, a: number) => mix(c, '#000000', a);
// Designs come from the database and end up in innerHTML: escape every text
// and attribute value, quotes included.
const ESC: Record<string, string> = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' };
const esc = (s: string) => String(s || '').replace(/[<>&"']/g, (c) => ESC[c]);
/** Only a hex colour reaches the SVG (and the colour maths); anything else is the default. */
const safeColor = (c: unknown): string => {
  if (typeof c !== 'string') return DEFAULT_DESIGN.color;
  const v = c.trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + v.slice(1).split('').map((x) => x + x).join('');
  return DEFAULT_DESIGN.color;
};

/** Merge a possibly-partial/null design with defaults, deriving emblem from a fallback icon. */
export function normalizeDesign(d: Partial<ShieldDesign> | null | undefined, fallbackEmoji?: string): ShieldDesign {
  return {
    shape: d?.shape ?? DEFAULT_DESIGN.shape,
    color: safeColor(d?.color),
    finish: d?.finish ?? DEFAULT_DESIGN.finish,
    rim: d?.rim ?? DEFAULT_DESIGN.rim,
    emblem: d?.emblem || fallbackEmoji || DEFAULT_DESIGN.emblem,
  };
}

export function shieldSVG(design: ShieldDesign, name: string | undefined, id: string, showBanner: boolean): string {
  const st = design;
  const p = SHAPES[st.shape] || SHAPES.heater;
  const base = safeColor(st.color);
  const fl = st.finish === 'metal' ? '#ffffff' : lighten(base, 0.34);
  const fm = base;
  const fd = st.finish === 'metal' ? darken(base, 0.42) : darken(base, 0.3);
  const rim = RIMS[st.rim] || RIMS.gold;
  const banner = showBanner && name
    ? `<g transform="translate(0 6)"><path d="M40 176 H160 L150 200 H50 Z" fill="url(#${id}r)"/><path d="M40 176 H160 L156 186 H44 Z" fill="#000" fill-opacity=".12"/><text x="100" y="190" font-size="15" font-weight="700" text-anchor="middle" fill="${darken(rim[2], 0.2)}" font-family="Georgia,serif">${esc(Array.from(name).slice(0, 16).join(''))}</text></g>`
    : '';
  return `<svg viewBox="0 0 200 240" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(name || 'badge')}">`
    + `<defs>`
    + `<linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rim[0]}"/><stop offset=".5" stop-color="${rim[1]}"/><stop offset="1" stop-color="${rim[2]}"/></linearGradient>`
    + `<linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${fl}"/><stop offset=".5" stop-color="${fm}"/><stop offset="1" stop-color="${fd}"/></linearGradient>`
    + `<linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/></linearGradient>`
    + `</defs>`
    + `<path d="${p}" fill="url(#${id}r)"/>`
    + `<g transform="translate(100 122) scale(.82) translate(-100 -122)"><path d="${p}" fill="url(#${id}f)"/><path d="${p}" fill="url(#${id}s)"/><path d="${p}" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="3"/></g>`
    + `<text x="100" y="118" font-size="62" text-anchor="middle" dominant-baseline="central">${esc(Array.from(st.emblem || '').slice(0, 12).join(''))}</text>`
    + banner
    + `</svg>`;
}

interface Props {
  design?: Partial<ShieldDesign> | null;
  fallbackEmoji?: string;
  name?: string;
  showBanner?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/** Renders a heraldic shield badge from a design (with graceful fallback). */
const Shield = ({ design, fallbackEmoji, name, showBanner = false, className, style }: Props) => {
  const uid = useId().replace(/[:]/g, '');
  const d = normalizeDesign(design, fallbackEmoji);
  return (
    <span
      className={className}
      style={{ display: 'inline-block', lineHeight: 0, ...style }}
      dangerouslySetInnerHTML={{ __html: shieldSVG(d, name, uid, showBanner) }}
    />
  );
};

export default Shield;
