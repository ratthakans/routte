import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Standalone build for the merchant PWA (scan / verify / record), deployed
// separately from the mobile app and the admin. Entry is merchant.html; the
// build:merchant script renames the output to index.html so static hosts
// (Vercel) serve it at the root.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  build: {
    outDir: "dist-merchant",
    emptyOutDir: true,
    target: "es2020",
    rollupOptions: {
      input: path.resolve(__dirname, "merchant.html"),
    },
  },
});
