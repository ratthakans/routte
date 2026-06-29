import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Standalone build for the admin back-office, deployed separately from the
// mobile/web app. Entry is admin.html; the build:admin script renames the
// output to index.html so static hosts (Vercel) serve it at the root.
export default defineConfig({
  plugins: [react()],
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
