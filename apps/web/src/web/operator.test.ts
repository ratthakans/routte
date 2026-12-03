import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { OPERATOR, OPERATOR_KIND, RECEIPT_TITLE, SUPPORT_EMAIL, checkoutOpen, dbdFilled, operatorFilled, operatorLine, receiptTitle, showVat } from './operator';

describe('required fields per kind', () => {
  const blank = { individual: { displayName: '', commercialRegNo: '', address: '', supportEmail: '' }, company: { legalName: '', taxId: '', address: '' } };
  it('individual needs name, commercial registration number and address (support email is optional)', () => {
    expect(operatorFilled('individual', blank)).toBe(false);
    expect(operatorFilled('individual', { ...blank, individual: { displayName: 'a', commercialRegNo: 'b', address: 'c', supportEmail: '' } })).toBe(true);
    expect(operatorFilled('individual', { ...blank, individual: { displayName: 'a', commercialRegNo: '', address: 'c', supportEmail: '' } })).toBe(false);
    // a company's fields don't open an individual's checkout
    expect(operatorFilled('individual', { ...blank, company: { legalName: 'a', taxId: 'b', address: 'c' } })).toBe(false);
  });
  it('company needs legal name, tax ID and address', () => {
    expect(operatorFilled('company', { ...blank, company: { legalName: 'a', taxId: 'b', address: 'c' } })).toBe(true);
    expect(operatorFilled('company', { ...blank, company: { legalName: 'a', taxId: '', address: 'c' } })).toBe(false);
  });
});

describe('operator line', () => {
  const data = { individual: { displayName: 'a', commercialRegNo: 'b', address: 'c', supportEmail: '' }, company: { legalName: 'x', taxId: 'y', address: 'z' } };
  it('individual shows the commercial registration, never a tax ID', () => {
    expect(operatorLine('en', 'individual', data)).toBe('a · Commercial registration no. b · c');
    expect(operatorLine('th', 'individual', data)).toBe('a · ทะเบียนพาณิชย์เลขที่ b · c');
    expect(operatorLine('en', 'individual', data)).not.toMatch(/tax/i);
  });
  it('company shows legal name, tax ID and address', () => {
    expect(operatorLine('en', 'company', data)).toBe('x · Tax ID y · z');
  });
});

describe('operator config', () => {
  it('with no environment variables: an individual with nothing filled, nothing shown, checkout closed', () => {
    expect(OPERATOR_KIND).toBe('individual');
    expect(Object.values(OPERATOR.individual).every((v) => v === '')).toBe(true);
    expect(Object.values(OPERATOR.company).every((v) => v === '')).toBe(true);
    expect(Object.values(OPERATOR.dbd).every((v) => v === '')).toBe(true);
    expect(operatorFilled()).toBe(false);
    expect(operatorLine('en')).toBe('');
    expect(operatorLine('th')).toBe('');
    expect(dbdFilled()).toBe(false);
    expect(checkoutOpen()).toBe(false);
  });
  it('falls back to the default support address', () => {
    expect(SUPPORT_EMAIL).toBe('hello@routte.to');
  });
  it('an individual has no VAT line and issues a receipt, not a tax invoice', () => {
    expect(showVat()).toBe(false);
    expect(RECEIPT_TITLE).toEqual({ th: 'ใบเสร็จรับเงิน', en: 'Receipt' });
    expect(receiptTitle()).not.toMatch(/ใบกำกับภาษี|tax invoice/i);
  });
  it('the website-only strings never say tax invoice', () => {
    for (const l of ['en', 'th']) {
      const s = fs.readFileSync(path.resolve(__dirname, `../i18n/web/${l}.json`), 'utf8');
      expect(s).not.toMatch(/ใบกำกับภาษี|tax invoice/i);
    }
  });
});

describe('values from the environment', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  const load = async (vars: Record<string, string>) => {
    vi.resetModules();
    for (const [k, v] of Object.entries(vars)) vi.stubEnv(`NEXT_PUBLIC_OPERATOR_${k}`, v);
    return import('./operator');
  };
  it('an individual opens checkout once name, registration number and address are set', async () => {
    const o = await load({ NAME: ' a ', COMMERCIAL_REG_NO: 'b', ADDRESS: 'c', SUPPORT_EMAIL: 's@example.com' });
    expect(o.operatorLine('en')).toBe('a · Commercial registration no. b · c');
    expect(o.SUPPORT_EMAIL).toBe('s@example.com');
    expect(o.checkoutOpen()).toBe(true);
  });
  it('a company uses the tax ID instead', async () => {
    const o = await load({ KIND: 'company', NAME: 'x', TAX_ID: 'y', ADDRESS: 'z', DBD_NO: 'd' });
    expect(o.operatorLine('en')).toBe('x · Tax ID y · z');
    expect(o.showVat()).toBe(true);
    expect(o.dbdFilled()).toBe(true);
  });
  it('stays closed while one required value is missing', async () => {
    const o = await load({ NAME: 'a', ADDRESS: 'c' });
    expect(o.operatorLine('en')).toBe('');
    expect(o.checkoutOpen()).toBe(false);
  });
});
