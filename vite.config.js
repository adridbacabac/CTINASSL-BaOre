import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * The Ba'Oré frontend must be opened on 127.0.0.1, not localhost.
 *
 * `CLIENT_ORIGIN` in server/.env is compared to the browser's Origin header as
 * a plain string, and the session cookie is only sent when the page and the API
 * share a site. Binding the dev server explicitly to 127.0.0.1 makes Vite print
 * the address that actually works, instead of the `localhost` it falls back to
 * for wildcard hosts such as 0.0.0.0.
 *
 * `strictPort` fails loudly when 5173 is taken. Auto-incrementing to another
 * port would silently break sign-in until CLIENT_ORIGIN was edited to match.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
  },
});
