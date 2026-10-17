// The local-story fields of a POI — rendered by the POI editor sheet
// (pages/Admin.tsx) and the First 300 place editor (pages/AdminFirst300.tsx),
// so both write the same words with the same limits.
import type { ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { GOOD_FOR } from '@/lib/experience';
import { STORY_LIMITS, type StoryForm } from '@/admin/poiStory';

export const StoryField = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-medium text-muted-foreground">{label}</label>
    {children}
  </div>
);

export const ChipPicker = ({ options, value, max, onChange }: {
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

export function StoryFields<T extends StoryForm>({ form, onChange }: { form: T; onChange: (next: T) => void }) {
  const set = (patch: Partial<StoryForm>) => onChange({ ...form, ...patch });
  return (
    <>
      <StoryField label="Story — why someone should experience this. True, specific, no marketing words.">
        <Textarea value={form.story || ''} onChange={(e) => set({ story: e.target.value })} rows={5} maxLength={STORY_LIMITS.story}
          placeholder="Third-generation potter; the kiln behind the shop still fires every Thursday…" />
        <p className="text-[10px] text-muted-foreground flex justify-between gap-2">
          <span>{form.story_source ? `Source: ${form.story_source}` : ''}</span>
          <span className="font-mono-data">{(form.story || '').length}/{STORY_LIMITS.story}</span>
        </p>
      </StoryField>
      <div className="grid grid-cols-2 gap-3">
        <StoryField label="Host name"><Input value={form.host_name || ''} maxLength={STORY_LIMITS.host_name} onChange={(e) => set({ host_name: e.target.value })} placeholder="Pa Noi" /></StoryField>
        <StoryField label="Host role"><Input value={form.host_role || ''} maxLength={STORY_LIMITS.host_role} onChange={(e) => set({ host_role: e.target.value })} placeholder="owner, chef…" /></StoryField>
      </div>
      <StoryField label="Since (year, CE)">
        <Input type="number" inputMode="numeric" min={1700} max={new Date().getFullYear()} value={form.since_year ?? ''}
          onChange={(e) => set({ since_year: parseInt(e.target.value) || null })} placeholder="1967" />
      </StoryField>
      <StoryField label="Good for">
        <ChipPicker options={GOOD_FOR} value={form.good_for || []} max={4} onChange={(good_for) => set({ good_for })} />
      </StoryField>
      <StoryField label="The moment (when it's at its best)"><Input value={form.best_moment || ''} maxLength={STORY_LIMITS.best_moment} onChange={(e) => set({ best_moment: e.target.value })} /></StoryField>
      <StoryField label="Order / do this"><Input value={form.order_this || ''} maxLength={STORY_LIMITS.order_this} onChange={(e) => set({ order_this: e.target.value })} /></StoryField>
      <StoryField label="Insider tip"><Input value={form.insider_tip || ''} maxLength={STORY_LIMITS.insider_tip} onChange={(e) => set({ insider_tip: e.target.value })} /></StoryField>
      <StoryField label="Stay away when"><Input value={form.avoid_when || ''} maxLength={STORY_LIMITS.avoid_when} onChange={(e) => set({ avoid_when: e.target.value })} /></StoryField>
    </>
  );
}
