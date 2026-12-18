// Render the same React tree at build time so the portfolio is readable before JS loads.
import { readFile, stat, unlink, writeFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { build, createServer } from "vite";

const manifestPath = "dist/.vite/manifest.json";
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

// The SSR dev server supplies source URLs. Match the client's hashed names
// before the preload scanner or hydration can request a second copy.
function clientImages(markup) {
  return markup.replace(/src="\/(src\/assets\/[^"]+)"/g, (_, source) => {
    const asset = manifest[source];
    if (!asset) throw new Error("Missing client asset " + source);
    return `src="/${asset.file}"`;
  });
}

// Only known build outputs get a long lifetime. A missing asset may
// otherwise match Pages' SPA fallback and cache the HTML for a year.
const files = new Set(Object.values(manifest).flatMap(
  entry => [entry.file, ...entry.css ?? [], ...entry.assets ?? []],
));
const rules = ["/\n  Cache-Control: no-cache"];
for (const file of [...files].sort()) {
  if (!/^assets\/.+-[\w-]{8}\.\w+$/.test(file)) throw new Error("Expected a fingerprinted asset " + file);
  rules.push(`/${file}\n  Cache-Control: public, max-age=31536000, immutable`);
}

const vite = await createServer({
  configFile: false,
  appType: "custom",
  esbuild: { jsx: "automatic" },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});

try {
  const { default: App } = await vite.ssrLoadModule("/src/App.tsx");
  const template = await readFile("dist/index.html", "utf8");
  const root = '<div id="root"></div>';
  if (!template.includes(root)) throw new Error("Missing React root in dist/index.html");
  const markup = clientImages(renderToString(createElement(App)));
  await writeFile("dist/index.html", template.replace(root, () => `<div id="root">${markup}</div>`));
  await writeFile("dist/_headers", rules.join("\n\n") + "\n");
  // Keep the rest of the portfolio on static Pages delivery. Only the
  // current release's films need single-range support for native playback.
  const movies = [...files].filter(file => file.endsWith(".mp4") && file.startsWith("assets/intro-"));
  const sizes = Object.fromEntries(await Promise.all(movies.map(async file =>
    ["/" + file, (await stat("dist/" + file)).size],
  )));
  const { projects } = await vite.ssrLoadModule("/src/data.ts");
  const worker = await build({
    configFile: false, publicDir: false, logLevel: "error",
    define: {
      MOVIE_SIZES: JSON.stringify(sizes),
      PROJECT_NAMES: JSON.stringify(projects.map(project => project.title)),
    },
    build: {
      lib: { entry: "backend/worker.js", formats: ["es"] },
      target: "es2022", write: false, minify: false,
    },
  });
  await writeFile("dist/_worker.js", worker[0].output[0].code);
  const include = [...Object.keys(sizes), "/api/messages", "/api/notifications"];
  await writeFile("dist/_routes.json", JSON.stringify({ version: 1, include, exclude: [] }));
  await unlink(manifestPath);
} finally {
  await vite.close();
}
