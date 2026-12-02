import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// The public, prerendered site (routte.to marketing, legal, launch notice, pass pages).
// It is a separate entry from the member app so these pages ship none of the app:
// no router tree of 20 screens, no Supabase client, no framer-motion, no all-locales JSON.
//
//   client:  vite build --config vite.web.config.ts                       → dist/ (adds web-*.js + web.html, keeps the app build)
//   server:  vite build --config vite.web.config.ts --ssr src/web/entry-server.tsx → dist-ssr/
//   then scripts/prerender.mjs renders every route to dist/{en,th}/…/index.html
//
// '@/i18n' is swapped for src/web/i18n.ts: pages call setLanguage() and the web
// version navigates to the other language's URL instead of switching in place.
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@\/i18n$/, replacement: path.resolve(__dirname, "./src/web/i18n.ts") },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
    ],
  },
  ssr: { noExternal: ["react-helmet-async"] },
  build: isSsrBuild
    ? { outDir: "dist-ssr", emptyOutDir: true, target: "node20", ssrEmitAssets: false, rollupOptions: { output: { entryFileNames: "entry-server.mjs", format: "es" } } }
    : {
        outDir: "dist",
        emptyOutDir: false, // the member app is already in dist/
        target: "es2020",
        cssCodeSplit: true,
        manifest: true, // prerender reads it to modulepreload each page's chunk
        rollupOptions: {
          input: path.resolve(__dirname, "web.html"),
          output: { entryFileNames: "assets/web-[hash].js" },
        },
      },
}));
