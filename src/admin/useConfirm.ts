import { createContext, useContext } from 'react';

export interface ConfirmOptions {
  title: string;
  description?: string;
  /** Label/value rows that spell out what will happen, e.g. Amount, Payee, Effect. */
  details?: { label: string; value: string }[];
  confirmLabel?: string;
  destructive?: boolean;
  /** When set, the confirm button stays disabled until this exact text is typed. */
  typeToConfirm?: string;
}
export type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

export const ConfirmContext = createContext<ConfirmFn | null>(null);

export const useConfirm = (): ConfirmFn => {
  const fn = useContext(ConfirmContext);
  if (!fn) throw new Error('useConfirm needs <ConfirmProvider>');
  return fn;
};
