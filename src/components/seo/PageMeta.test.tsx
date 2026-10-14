import { describe, it, expect } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import '@/i18n';
import PageMeta from './PageMeta';

// react-helmet-async 3.x never wrote to <head> under React 18, so every public
// page kept index.html's title. This pins the 2.x behaviour the pages rely on.
describe('PageMeta', () => {
  it('writes title, description, canonical and og tags', async () => {
    document.head.innerHTML = '<meta data-rh="true" name="description" content="static" />';
    render(
      <HelmetProvider>
        <PageMeta path="/privacy" title="Privacy Policy | Routte" description="What Routte collects." />
      </HelmetProvider>,
    );
    await waitFor(() => expect(document.title).toBe('Privacy Policy | Routte'));
    const descs = document.head.querySelectorAll('meta[name="description"]');
    expect(descs).toHaveLength(1); // index.html's tag is replaced, not duplicated
    expect(descs[0].getAttribute('content')).toBe('What Routte collects.');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://routte.to/privacy');
    expect(document.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe('https://routte.to/privacy');
    expect(document.head.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe('Privacy Policy | Routte');
  });
});
