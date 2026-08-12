import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig({
  plugins: [
    react(),
    // @solana/web3.js expects Node globals (Buffer, process, global) that
    // don't exist in a real browser — this fills them in at build time.
    // Without it, wallet transactions fail silently before ever reaching
    // the wallet extension.
    nodePolyfills({ globals: { Buffer: true, global: true, process: true } }),
  ],
  server: {
    proxy: {
      "/.netlify/functions": "http://localhost:9999",
    },
  },
});
