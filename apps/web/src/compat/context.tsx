'use client';
// What a public page needs to know about where it is: language prefix and the page's languages.
import { createContext, useContext } from 'react';

export type Lang = 'th' | 'en';
export interface WebCtx { lang: Lang; langs: Lang[] }
export const WebContext = createContext<WebCtx>({ lang: 'en', langs: ['en'] });
export const useWeb = () => useContext(WebContext);
