import type { ReactNode } from 'react';

/** Thai must never be letter-spaced (it breaks the script). Text that mixes Thai into a tracked English
 *  label — e.g. the bilingual descriptor — wraps each Thai run in a lang="th" span, which web.css un-tracks. */
export default function ThaiSafe({ text }: { text: string }): ReactNode {
  return text.split(/([฀-๿][฀-๿\s]*)/).map((part, i) => (/[฀-๿]/.test(part) ? <span key={i} lang="th">{part}</span> : part));
}
