'use client';
import { MapPin } from 'lucide-react';

/** A stop's photo as a square thumbnail, or — until the backend supplies one — a designed placeholder, so cards keep one shape. */
const StopThumb = ({ src, position, size = 72 }: { src: string | null; position: number; size?: number }) => (
  <div className="shrink-0 rounded-2xl overflow-hidden border border-border bg-gradient-to-br from-accent/25 to-card flex items-center justify-center relative" style={{ width: size, height: size }}>
    {src
      ? <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" className="w-full h-full object-cover" />
      : <><MapPin className="w-5 h-5 text-accent/70" /><span className="absolute bottom-1 right-1.5 text-[11px] font-mono-data font-bold text-foreground/70">{position}</span></>}
  </div>
);

export default StopThumb;
