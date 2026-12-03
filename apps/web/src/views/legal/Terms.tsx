'use client';
import LegalDoc from './LegalDoc';

// Content lives in the locale files so the English and Thai stay side by side.
const Terms = () => <LegalDoc doc="terms" backTo="/auth" />;

export default Terms;
