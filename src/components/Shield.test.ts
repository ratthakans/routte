import { describe, it, expect } from 'vitest';
import { shieldSVG, normalizeDesign } from './Shield';

describe('shieldSVG', () => {
  it('escapes the emblem, the name and quotes, and only takes a hex colour', () => {
    const d = normalizeDesign({ color: '#fff" onload="x', emblem: '<img src=x onerror=1>' });
    expect(d.color).toBe('#f97316');
    const svg = shieldSVG(d, '"><script>', 'id1', true);
    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('<img');
    expect(svg).toContain('aria-label="&quot;&gt;&lt;script&gt;"');
  });

  it('keeps a valid colour, expanding the short form', () => {
    expect(normalizeDesign({ color: '#0a8' }).color).toBe('#00aa88');
    expect(normalizeDesign({ color: '#123456' }).color).toBe('#123456');
  });
});
