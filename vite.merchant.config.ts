import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Standalone build for the Routte Merchant app (partner.routte.to), part of the
// same monorepo as the member + admin apps. Entry is merchant.html; build:merchant
// renames the output to index.html so Vercel serves it at the root.
export default defineConfig({
  plugins: [
    react(),
    // Dev only: the entry is merchant.html, so http://localhost:<port>/ would
    // otherwise serve index.html — the member app. Routes themselves live in
    // the hash (HashRouter), e.g. /#/place.
    {
      name: "spa-fallback",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          const url = req.url || "";
          if (req.method === "GET" && !url.includes(".") && !url.startsWith("/@") && !url.startsWith("/src")) req.url = "/merchant.html";
          next();
        });
      },
    },
  ],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: {
    outDir: "dist-merchant",
    emptyOutDir: true,
    target: "es2020",
    rollupOptions: { input: path.resolve(__dirname, "merchant.html") },
  },
});
