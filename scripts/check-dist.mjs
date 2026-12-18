// Runs after the build. Checks that the built page keeps its Content Security Policy,
// loads only its own files by relative paths, and ships no source maps.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const DIST = new URL("../dist/", import.meta.url);
const distPath = decodeURIComponent(DIST.pathname).replace(/^\/([A-Za-z]:)/, "$1");
const problems = [];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const html = readFileSync(join(distPath, "index.html"), "utf8");

const csp = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(html);
if (!csp) problems.push("index.html has no Content-Security-Policy meta tag");
else {
  const policy = csp[1].replaceAll("&#39;", "'").replaceAll("&quot;", '"');
  for (const part of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'none'", "form-action 'none'"]) {
    if (!policy.includes(part)) problems.push(`the policy lacks ${part}`);
  }
  if (html.indexOf(csp[0]) > html.search(/<script|<link/i)) problems.push("the policy comes after a script or link tag");
}

for (const tag of html.match(/<(script|link|img|iframe|source)\b[^>]*>/gi) ?? []) {
  for (const [, attr, value] of tag.matchAll(/\b(src|href)="([^"]*)"/gi)) {
    if (value.startsWith("data:")) continue;
    if (!value.startsWith("./")) problems.push(`${attr}="${value}" is not a relative path`);
  }
}

const files = walk(distPath);
for (const file of files) {
  const name = relative(distPath, file).split("\\").join("/");
  if (name.endsWith(".map")) problems.push(`${name} is a source map`);
  if (!/\.(js|css|html)$/.test(name)) continue;
  const text = readFileSync(file, "utf8");
  if (text.includes("sourceMappingURL")) problems.push(`${name} points to a source map`);
  if (/\bimport\s*\(?\s*["'](https?:)?\/\//.test(text) || /\bfrom\s*["'](https?:)?\/\//.test(text)) {
    problems.push(`${name} imports from another origin`);
  }
  for (const [, url] of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
    if (/^(https?:)?\/\//.test(url)) problems.push(`${name} loads ${url} from another origin`);
  }
  if (name.endsWith(".css") && /@import/.test(text)) problems.push(`${name} uses @import`);
}

if (problems.length) {
  console.error(`check-dist found ${problems.length} problem(s):`);
  for (const p of problems) console.error(`- ${p}`);
  process.exit(1);
}
console.log(`check-dist: ${files.length} files, policy in place, relative paths only, no source maps.`);
