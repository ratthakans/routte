import PassWallet from '@/views/pass/PassWallet';
import WalletShell from '@/web/WalletShell';

// Opened from the purchase email (and from Stripe with ?paid=1). The token is read in the browser; nothing about the
// order is rendered on the server, so this page is one static shell for every token.
export const dynamic = 'force-static';
export const dynamicParams = false; // other tokens are rewritten to this shell (next.config)
export const generateStaticParams = () => [{ token: '_' }];

export default function Page() {
  return <WalletShell><PassWallet /></WalletShell>;
}
