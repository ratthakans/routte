import Shield, { type ShieldDesign, type ShieldShape, type ShieldFinish, type ShieldRim } from '@/components/Shield';

const SHAPES: { v: ShieldShape; l: string }[] = [
  { v: 'heater', l: 'Classic' }, { v: 'rounded', l: 'Rounded' }, { v: 'pointed', l: 'Crest' }, { v: 'round', l: 'Roundel' },
];
const FINISHES: { v: ShieldFinish; l: string }[] = [{ v: 'enamel', l: 'Enamel' }, { v: 'metal', l: 'Metal' }];
const RIMS: { v: ShieldRim; l: string }[] = [{ v: 'gold', l: 'Gold' }, { v: 'silver', l: 'Silver' }, { v: 'bronze', l: 'Bronze' }, { v: 'accent', l: 'Accent' }];
const COLORS = ['#f97316', '#10b981', '#2f6bff', '#8b5cf6', '#e11d48', '#d4a017', '#14b8a6', '#64748b', '#334155'];
const EMBLEMS = ['🧭', '⛰️', '🏝️', '🌊', '✈️', '🏮', '🐘', '☕', '🌶️', '🏄', '🎒', '🌅', '🗺️', '💻', '🤝', '🎏', '🛺', '🔥'];

interface Props {
  value: ShieldDesign;
  name: string;
  onChange: (d: ShieldDesign) => void;
  onNameChange: (n: string) => void;
}

const Label = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[10px] font-mono-data uppercase tracking-[0.16em] text-muted-foreground font-bold mt-4 mb-1.5">{children}</p>
);

const BadgeDesigner = ({ value, name, onChange, onNameChange }: Props) => {
  const set = (patch: Partial<ShieldDesign>) => onChange({ ...value, ...patch });

  return (
    <div>
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-border surface-2 p-5">
        <div className="w-28"><Shield design={value} name={name} showBanner /></div>
        <input
          value={name} onChange={(e) => onNameChange(e.target.value)} placeholder="Badge name"
          className="w-full max-w-[220px] text-center h-10 rounded-xl border border-border bg-background px-3 text-sm font-display font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
        />
      </div>

      <Label>Shape</Label>
      <div className="flex flex-wrap gap-1.5">
        {SHAPES.map((s) => (
          <button key={s.v} onClick={() => set({ shape: s.v })}
            className={`px-3 h-8 rounded-lg text-[12px] font-bold border ${value.shape === s.v ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-muted-foreground'}`}>{s.l}</button>
        ))}
      </div>

      <Label>Colour</Label>
      <div className="flex flex-wrap gap-2">
        {COLORS.map((c) => (
          <button key={c} onClick={() => set({ color: c })} aria-label={`Colour ${c}`}
            className={`w-7 h-7 rounded-lg ${value.color === c ? 'ring-2 ring-offset-2 ring-offset-background ring-foreground' : ''}`} style={{ background: c }} />
        ))}
      </div>

      <Label>Finish</Label>
      <div className="flex gap-1.5">
        {FINISHES.map((f) => (
          <button key={f.v} onClick={() => set({ finish: f.v })}
            className={`px-3 h-8 rounded-lg text-[12px] font-bold border ${value.finish === f.v ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-muted-foreground'}`}>{f.l}</button>
        ))}
      </div>

      <Label>Rim</Label>
      <div className="flex flex-wrap gap-1.5">
        {RIMS.map((r) => (
          <button key={r.v} onClick={() => set({ rim: r.v })}
            className={`px-3 h-8 rounded-lg text-[12px] font-bold border ${value.rim === r.v ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-muted-foreground'}`}>{r.l}</button>
        ))}
      </div>

      <Label>Emblem</Label>
      <div className="grid grid-cols-9 gap-1.5">
        {EMBLEMS.map((e) => (
          <button key={e} onClick={() => set({ emblem: e })}
            className={`aspect-square flex items-center justify-center text-lg rounded-lg border ${value.emblem === e ? 'border-accent bg-coral-light' : 'border-border surface-2'}`}>{e}</button>
        ))}
      </div>
    </div>
  );
};

export default BadgeDesigner;
