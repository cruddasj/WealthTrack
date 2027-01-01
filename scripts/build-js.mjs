// Keep the existing classic-script entry points for offline clients and Jest.
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { strict as assert } from "node:assert";
import order from "./app-order.json" with { type: "json" };

const entries = { utilities: ["utilities"], forecast: ["forecast"], app: order };
const files = readdirSync("src/ts", { recursive: true })
  .filter(name => name.endsWith(".ts") && !name.endsWith(".d.ts"))
  .map(name => name.replaceAll("\\", "/").slice(0, -3));
assert.deepEqual(Object.values(entries).flat().sort(), files.sort(),
  "Include each TypeScript source exactly once in the build");

// Read the version after the release workflow updates it.
const { version } = JSON.parse(readFileSync("assets/version.json", "utf8"));
mkdirSync("src/js", { recursive: true });
for (const [entry, sources] of Object.entries(entries)) {
  const js = sources.map(name => {
    const code = readFileSync(`dist/ts/${name}.js`, "utf8");
    return `// Generated from src/ts/${name}.ts. Do not edit here.\n${code}`;
  }).join("\n");
  const stamp = entry === "app" ? `const RUNNING_VERSION = ${JSON.stringify(version)};\n` : "";
  writeFileSync(`src/js/${entry}.js`, stamp + js);
}

const { icons } = JSON.parse(readFileSync("manifest.webmanifest", "utf8"));
const worker = readFileSync("dist/worker/service-worker.js", "utf8");
writeFileSync("service-worker.js", `// Generated from src/worker/service-worker.ts
const APP_VERSION = ${JSON.stringify(version)};
const APP_ICONS = ${JSON.stringify(icons.map(icon => "./" + icon.src))};
${worker}`);
