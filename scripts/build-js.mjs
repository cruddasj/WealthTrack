// Keep the existing classic-script entry points for offline clients and Jest.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { strict as assert } from "node:assert";
import order from "./app-order.json" with { type: "json" };

const entries = { utilities: ["utilities"], forecast: ["forecast"], app: order };
const files = readdirSync("src/ts", { recursive: true })
  .filter(name => name.endsWith(".ts") && !name.endsWith(".d.ts"))
  .map(name => name.replaceAll("\\", "/").slice(0, -3));
assert.deepEqual(Object.values(entries).flat().sort(), files.sort(),
  "Include each TypeScript source exactly once in the build");

for (const [entry, sources] of Object.entries(entries)) {
  const js = sources.map(name => {
    const code = readFileSync(`dist/ts/${name}.js`, "utf8");
    return `// Generated from src/ts/${name}.ts. Do not edit here.\n${code}`;
  }).join("\n");
  publish(`src/js/${entry}.js`, js);
}

// The release workflow updates this line and assets/version.json together.
const { version } = JSON.parse(readFileSync("assets/version.json", "utf8"));
const worker = readFileSync("dist/worker/service-worker.js", "utf8");
publish("service-worker.js", `// Generated from src/worker/service-worker.ts
const APP_VERSION = ${JSON.stringify(version)};
${worker}`);

function publish(file, js) {
  if (process.argv.includes("--check")) {
    if (readFileSync(file, "utf8") !== js) throw new Error(`Run npm run build:js to refresh ${file}`);
  } else {
    writeFileSync(file, js);
  }
}
