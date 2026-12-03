'use client';
import { useWeb } from '@/compat/context';
import { OPERATOR, operatorFilled } from './operator';

const TAX = { th: 'เลขประจำตัวผู้เสียภาษี', en: 'Tax ID' };

/** Legal name, tax ID and address — only once the operator is filled in; nothing at all before that. */
export default function OperatorBlock({ className = '' }: { className?: string }) {
  const { lang } = useWeb();
  if (!operatorFilled()) return null;
  return (
    <p className={`text-[11px] text-muted-foreground leading-relaxed ${className}`}>
      {OPERATOR.legalName} · {TAX[lang]} {OPERATOR.taxId} · {OPERATOR.address}
    </p>
  );
}
