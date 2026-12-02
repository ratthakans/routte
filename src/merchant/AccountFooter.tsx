import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Headset } from 'lucide-react';
import SupportChat from '@/components/SupportChat';
import { useDeleteAccount } from './useDeleteAccount';

/** Support + delete account for screens that have no Settings page yet. */
const AccountFooter = () => {
  const { t } = useTranslation();
  const [supportOpen, setSupportOpen] = useState(false);
  const { deleting, deleteAccount } = useDeleteAccount();
  return (
    <div className="mt-10 pt-4 border-t border-border/60 flex flex-col items-center gap-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <button onClick={() => setSupportOpen(true)} className="min-h-11 px-4 inline-flex items-center gap-2 text-sm font-semibold text-foreground">
        <Headset className="w-4 h-4" /> {t('merchant.more.contactSupport')}
      </button>
      <button onClick={deleteAccount} disabled={deleting} className="min-h-11 px-4 text-sm text-muted-foreground hover:text-destructive disabled:opacity-50">
        {deleting ? t('merchant.more.deleting') : t('merchant.more.deleteAccount')}
      </button>
      <SupportChat open={supportOpen} onClose={() => setSupportOpen(false)} app="merchant" />
    </div>
  );
};

export default AccountFooter;
