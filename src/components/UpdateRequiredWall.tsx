import { useTranslation } from 'react-i18next';
import { ArrowDownToLine } from 'lucide-react';

interface Props {
  /** Server-supplied reason, shown instead of the default line when present. */
  message?: string | null;
  /** Shown small at the bottom so a venue can read the numbers down the phone. */
  installedBuild?: number | null;
  requiredBuild?: number | null;
}

/**
 * Full-screen block for a build the server has retired. Deliberately offers no
 * way past it — the builds this gate exists to stop are ones that mislead staff
 * about whether a customer was charged.
 */
const UpdateRequiredWall = ({ message, installedBuild, requiredBuild }: Props) => {
  const { t } = useTranslation();
  return (
  <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background px-8 text-center">
    <div className="w-16 h-16 rounded-2xl bg-accent/12 border border-accent/25 flex items-center justify-center mb-5">
      <ArrowDownToLine className="w-7 h-7 text-accent" />
    </div>

    <h1 className="text-xl font-display font-bold text-foreground mb-2">{t('walls.updateTitle')}</h1>

    <p className="text-sm text-muted-foreground leading-relaxed max-w-xs mb-8">
      {message || 'This version is no longer supported. Please install the latest update to keep using Routte.'}
    </p>

    <a
      href="https://apps.apple.com/app/id6792790230"
      className="h-12 px-7 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2"
    >
      <ArrowDownToLine className="w-4 h-4" /> Get the update
    </a>

    {installedBuild != null && requiredBuild != null && (
      <p className="mt-8 text-[11px] font-mono-data text-muted-foreground/70">
        build {installedBuild} · requires {requiredBuild}
      </p>
    )}
  </div>
);
};

export default UpdateRequiredWall;
