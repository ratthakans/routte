'use client';
import { useTranslation } from 'react-i18next';
import type { Lang } from '@/lib/pass';

export const useLang = (): Lang => {
  const { i18n } = useTranslation();
  return i18n.language?.startsWith('th') ? 'th' : i18n.language?.startsWith('zh') ? 'zh' : 'en';
};
