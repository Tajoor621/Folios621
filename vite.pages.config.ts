import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const rootDir = import.meta.dirname;

export default defineConfig({
  root: `${rootDir}/pages`,
  base: "./",
  publicDir: `${rootDir}/pages/public`,
  plugins: [react(), tailwindcss()],
  resolve: {
    tsconfigPaths: true,
  },
  build: {
    outDir: `${rootDir}/pages-dist`,
    emptyOutDir: true,
  },
});
