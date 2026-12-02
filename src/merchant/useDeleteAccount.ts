import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

/**
 * App Store 5.1.1(v): an account made in the app can be deleted in the app —
 * including by someone who has not got a venue yet (Register). The venue's
 * listing, past perks and charges stay with the venue; only this login and its
 * link to the venue go.
 */
export function useDeleteAccount() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const deleteAccount = async () => {
    if (!window.confirm(t('merchant.more.deleteConfirm'))) return;
    setDeleting(true);
    try {
      const { error } = await supabase.rpc('delete_account');
      if (error) throw error;
      const { error: outErr } = await supabase.auth.signOut();
      if (outErr) await supabase.auth.signOut({ scope: 'local' });
      navigate('/login', { replace: true });
    } catch {
      setDeleting(false);
      toast.error(t('merchant.more.deleteFailed'));
    }
  };
  return { deleting, deleteAccount };
}
