import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, Bell, Check } from 'lucide-react';
import { useRouteStore } from '@/stores/useRouteStore';
import { useTranslation } from 'react-i18next';

const formatTime = (iso: string) => {
  const d = new Date(iso);
  const diffM = (Date.now() - d.getTime()) / 60000;
  if (diffM < 1) return 'just now';
  if (diffM < 60) return `${Math.floor(diffM)}m ago`;
  if (diffM < 1440) return `${Math.floor(diffM / 60)}h ago`;
  return d.toLocaleDateString();
};

const Notifications = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { notifications, markAllNotificationsRead } = useRouteStore();

  useEffect(() => {
    const t = setTimeout(() => markAllNotificationsRead(), 600);
    return () => clearTimeout(t);
  }, [markAllNotificationsRead]);

  return (
    <div className="min-h-screen flex flex-col bg-background pb-24 md:pb-24">
      <div className="w-full max-w-2xl mx-auto md:px-8 flex flex-col flex-1">
      <header className="flex items-center justify-between px-5 pt-5 pb-3">
        <button onClick={() => navigate(-1)} aria-label="Back" className="text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full p-1 -m-1"><ChevronLeft className="w-5 h-5" /></button>
        <span className="text-sm font-logo text-foreground">{t('notifications.title')}</span>
        <button onClick={markAllNotificationsRead} className="text-[11px] text-accent font-semibold flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1">
          <Check className="w-3 h-3" /> {t('common.readAll', 'Read all')}
        </button>
      </header>

      <div className="flex-1 px-5 pb-6 space-y-2">
        {notifications.length === 0 && (
          <div className="text-center py-16">
            <div className="w-14 h-14 rounded-2xl bg-secondary mx-auto mb-3 flex items-center justify-center">
              <Bell className="w-6 h-6 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium text-foreground">{t('notifications.empty')}</p>
            <p className="text-xs text-muted-foreground mt-1">{t('notifications.emptyBody')}</p>
          </div>
        )}
        {notifications.map((n, i) => (
          <motion.div key={n.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
            className={`p-3 rounded-xl border ${n.read ? 'border-border bg-card' : 'border-accent/30 bg-coral-light'}`}>
            <div className="flex items-start gap-2">
              {!n.read && <span className="w-2 h-2 rounded-full bg-accent mt-1.5" />}
              <div className="flex-1">
                <p className="text-sm font-display font-semibold text-foreground">{n.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{n.body}</p>
                <p className="text-[10px] text-muted-foreground/60 mt-1">{formatTime(n.createdAt)}</p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
      </div>
    </div>
  );
};

export default Notifications;
