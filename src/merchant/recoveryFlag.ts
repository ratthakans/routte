// Imported first by main.tsx, before the Supabase client clears the URL.
// A password-recovery link lands as ?code=… (PKCE) or #…type=recovery; remember
// that this page load was a recovery so the reset screen can tell a recovery
// session from an ordinary signed-in one.
try {
  const href = window.location.href;
  if (/[?&#]type=recovery/.test(href) || /[?&]reset=1/.test(href)) {
    sessionStorage.setItem('routte_recovery', '1');
  }
} catch { /* storage unavailable */ }
export {};
