import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Standalone build for the admin back-office, deployed separately from the
// mobile/web app. Entry is admin.html; the build:admin script renames the
// output to index.html so static hosts (Vercel) serve it at the root.
export default defineConfig({
  plugins: [
    react(),
    // Dev only: the entry is admin.html, so http://localhost:<port>/ would
    // otherwise serve index.html — the member app. Routes themselves live in
    // the hash (HashRouter), e.g. /#/place.
    {
      name: "spa-fallback",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          const url = req.url || "";
          if (req.method === "GET" && !url.includes(".") && !url.startsWith("/@") && !url.startsWith("/src")) req.url = "/admin.html";
          next();
        });
      },
    },
  ],
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  build: {
    outDir: "dist-admin",
    emptyOutDir: true,
    target: "es2020",
    rollupOptions: {
      input: path.resolve(__dirname, "admin.html"),
    },
  },
});
