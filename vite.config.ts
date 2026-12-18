import { defineConfig, type Plugin } from "vite";

/** The page loads only its own files and sends nothing anywhere. */
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
  "connect-src 'none'; form-action 'none'; base-uri 'self'";

/** Adds the Content Security Policy to the built page only, so the dev server keeps working. */
function contentSecurityPolicy(): Plugin {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml(html) {
      const meta = `<meta http-equiv="Content-Security-Policy" content="${CSP}">`;
      return html.replace(/(<meta charset="UTF-8" \/>)/, `$1\n    ${meta}`);
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [contentSecurityPolicy()],
  build: {
    outDir: "dist",
    target: "es2022",
    sourcemap: false,
    modulePreload: { polyfill: false },
  },
  server: { port: 5185, strictPort: true },
  preview: { port: 5185, strictPort: true },
});
