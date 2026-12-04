// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

// Vercel sets this during builds. Select Nitro's Vercel output there while
// keeping the Lovable sandbox's own deployment target unchanged.
const isVercelBuild = Boolean(process.env["VERCEL"]);

// Disponibiliza o arquivo .env (DATABASE_URL, ADMIN_PASSWORD) em process.env no servidor de desenvolvimento.
for (const [key, value] of Object.entries(loadEnv(process.env["NODE_ENV"] ?? "development", process.cwd(), ""))) {
  if (process.env[key] === undefined) process.env[key] = value;
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  ...(isVercelBuild ? { nitro: { preset: "vercel" } } : {}),
});
