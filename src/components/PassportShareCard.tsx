import { forwardRef } from 'react';
import type { Tier, Badge } from '@/lib/passport';
import { TIER_META } from '@/lib/passport';
import type { PassportProgress } from '@/lib/passportGame';
import Shield from '@/components/Shield';

interface Props {
  name: string;
  tier: Tier;
  progress: PassportProgress | null;
  saved: number;
  badges: Badge[];
  avatar?: string | null;
}

/**
 * Fixed-size, self-contained passport card designed to be rasterized to PNG
 * (html-to-image) and shared. Everything is inline so computed styles survive.
 */
const PassportShareCard = forwardRef<HTMLDivElement, Props>(
  ({ name, tier, progress, saved, badges, avatar }, ref) => {
    const meta = TIER_META[tier];
    const earned = progress?.achievements.filter((a) => a.earned).slice(0, 6) ?? [];
    const communityBadges = badges.filter((b) => b.source !== 'tier').slice(0, 4);

    return (
      <div
        ref={ref}
        style={{
          width: 360,
          borderRadius: 28,
          overflow: 'hidden',
          position: 'relative',
          background: 'linear-gradient(150deg, #1a1410 0%, #0d0b09 55%, #08070a 100%)',
          color: '#fff',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          border: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        {/* accent wash */}
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(120% 80% at 15% 0%, rgba(249,115,22,0.28), transparent 60%)' }} />

        <div style={{ position: 'relative', padding: 24 }}>
          {/* header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 17, fontWeight: 800, letterSpacing: '0.14em' }}>ROUTTE</span>
            <span style={{ fontSize: 9, letterSpacing: '0.28em', textTransform: 'uppercase', color: '#f9a86b', fontWeight: 700 }}>Passport</span>
          </div>

          {/* tier */}
          <div style={{ marginTop: 22, display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{
              width: 66, height: 66, borderRadius: '50%', flexShrink: 0, overflow: 'hidden',
              border: '2px solid rgba(249,115,22,0.6)', background: '#221a14',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, fontWeight: 800,
            }}>
              {avatar ? <img src={avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div style={{ fontSize: 24, lineHeight: 1 }}>{meta.icon}</div>
              <div style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{meta.name}</div>
              <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.6)', marginTop: 2 }}>{name}</div>
            </div>
          </div>

          {/* level + stats */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 22 }}>
            <div style={{
              width: 56, height: 56, borderRadius: 18, flexShrink: 0,
              background: 'linear-gradient(135deg, #f97316, #fb923c)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            }}>
              <span style={{ fontSize: 8, letterSpacing: '0.1em', opacity: 0.85 }}>LVL</span>
              <span style={{ fontSize: 22, fontWeight: 800, lineHeight: 1 }}>{progress?.level ?? 1}</span>
            </div>
            <div style={{ display: 'flex', gap: 18 }}>
              <Stat value={progress?.cities ?? 0} label="cities" />
              <Stat value={progress?.trips ?? 0} label="trips" />
              <Stat value={progress?.stamps ?? 0} label="stamps" />
            </div>
          </div>

          {/* saved */}
          <div style={{
            marginTop: 18, padding: '12px 16px', borderRadius: 16,
            background: 'rgba(249,115,22,0.12)', border: '1px solid rgba(249,115,22,0.25)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>Saved on the road</span>
            <span style={{ fontSize: 20, fontWeight: 800, color: '#fb923c' }}>฿{saved.toLocaleString()}</span>
          </div>

          {/* achievements */}
          {earned.length > 0 && (
            <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
              {earned.map((a) => (
                <div key={a.code} style={{
                  width: 40, height: 40, borderRadius: 12, fontSize: 20,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
                }}>{a.icon}</div>
              ))}
            </div>
          )}

          {/* community badge crests */}
          {communityBadges.length > 0 && (
            <div style={{ display: 'flex', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
              {communityBadges.map((b) => (
                <div key={b.id} style={{ width: 48 }}>
                  <Shield design={b.design as Record<string, unknown> | null} fallbackEmoji={b.icon} name={b.name} />
                </div>
              ))}
            </div>
          )}

          {/* footer */}
          <div style={{ marginTop: 22, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)' }}>Travel with a story</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#f9a86b' }}>routte.to</span>
          </div>
        </div>
      </div>
    );
  }
);

const Stat = ({ value, label }: { value: number; label: string }) => (
  <div>
    <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1 }}>{value}</div>
    <div style={{ fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginTop: 3 }}>{label}</div>
  </div>
);

PassportShareCard.displayName = 'PassportShareCard';
export default PassportShareCard;
