// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  // Rýchlosť: súbory webu (JS, CSS) sa pri builde predkomprimujú (gzip aj
  // brotli) a server ich pošle komprimované. Súbory v /assets majú v názve
  // otlačok obsahu, takže si ich prehliadač smie nechať natrvalo.
  // Typy balíka poznajú len preset/output, Nitro však dostane všetky voľby.
  nitro: {
    compressPublicAssets: { gzip: true, brotli: true },
    routeRules: {
      "/assets/**": { headers: { "cache-control": "public, max-age=31536000, immutable" } },
    },
  } as unknown as { preset?: string },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
