'use client';
import { useEffect } from 'react';

/**
 * Scroll-reveal for below-the-fold blocks, without framer-motion: elements with
 * class `reveal` get class `in` when they enter the viewport. The hidden state
 * only applies when <html class="js"> (see web.css), so crawlers, no-JS visitors
 * and the first paint always see the content.
 */
export function useReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('.reveal:not(.in)'));
    if (!els.length) return;
    if (typeof IntersectionObserver === 'undefined') { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}
