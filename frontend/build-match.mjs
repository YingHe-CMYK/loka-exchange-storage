import { build } from "../storage/node_modules/esbuild/lib/main.js";
import { copyFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));

await build({
  entryPoints: ["../web/match-v12/markets.js"],
  bundle: true,
  format: "esm",
  outfile: "../web/match.js",
  legalComments: "none",
  minifySyntax: true,
});

const built = readFileSync("../web/match.js", "utf8");
if (/现金流公司|我的分身|节点与上柜|可扩展类目|\+领币|split_bps|split_pct|节点分成|分佣|AIUSD/i.test(built)) {
  throw Error("Retired or forbidden terms detected in V16 market bundle");
}

for (const f of [
  "match.js",
  "match.css",
  "match.html",
  "match-v12/markets.js",
  "match-v12/data.js",
  "match-v12/compute.js",
  "match-v12/engine-client.js",
  "match-v12/twin-panel.js",
]) {
  copyFileSync("../web/" + f, f);
}
console.log(`Built V16 bundle -> web/match.js (${built.length} bytes)`);
