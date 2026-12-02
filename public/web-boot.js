// Runs before first paint on the prerendered public site: enables scroll-reveal styling
// and applies a saved light theme (same key the member app uses).
document.documentElement.classList.add('js');
try { if (localStorage.getItem('routte-theme') === 'light') { document.documentElement.classList.remove('dark'); document.documentElement.classList.add('light'); } } catch (e) {}
