'use client';
/* eslint-disable @next/next/no-img-element */
import { useWeb } from '@/compat/context';
import { OPERATOR, dbdFilled, operatorFilled, operatorLine } from './operator';

/** Operator details (and the DBD Registered mark, when there is one) — only once filled in; nothing at all before that. */
export default function OperatorBlock({ className = '' }: { className?: string }) {
  const { lang } = useWeb();
  const showOperator = operatorFilled();
  const showDbd = dbdFilled();
  if (!showOperator && !showDbd) return null;
  return (
    <div className={`text-[11px] text-muted-foreground leading-relaxed ${className}`}>
      {showOperator && <p>{operatorLine(lang === 'th' ? 'th' : 'en')}</p>}
      {showDbd && (
        <p className="mt-1 inline-flex items-center gap-2">
          {OPERATOR.dbd.markImageUrl.startsWith('https://') && <img src={OPERATOR.dbd.markImageUrl} alt="DBD Registered" height={28} className="h-7 w-auto" />}
          <span>{lang === 'th' ? 'จดทะเบียนพาณิชย์อิเล็กทรอนิกส์ (DBD Registered)' : 'DBD Registered'} · {OPERATOR.dbd.registrationNo}</span>
        </p>
      )}
    </div>
  );
}
