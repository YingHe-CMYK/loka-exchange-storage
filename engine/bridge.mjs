// Run the existing exchange Worker against a separate local SQLite database.
import { DatabaseSync } from "node:sqlite";
import { createInterface } from "node:readline";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import market from "./market.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const db = new DatabaseSync(
  process.env.LOKA_MARKET_DB || path.join(here, "../.market.sqlite"),
);
db.exec(
  "PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS local_schema (file TEXT PRIMARY KEY)",
);
for (const file of fs
  .readdirSync(here)
  .filter((x) => x.endsWith(".sql"))
  .sort()) {
  if (db.prepare("SELECT file FROM local_schema WHERE file=?").get(file))
    continue;
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(fs.readFileSync(path.join(here, file), "utf8"));
    db.prepare("INSERT INTO local_schema VALUES(?)").run(file);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
const fixtures = [
  [
    "relayfield",
    "Relayfield",
    "Customer support",
    "Resolves support tickets for online stores.",
    84000,
    12000000,
    350000,
  ],
  [
    "ledgerfern",
    "Ledgerfern",
    "Finance",
    "Reconciles payments for finance teams.",
    62500,
    8000000,
    200000,
  ],
  [
    "patchline",
    "Patchline",
    "Developer tools",
    "Triages and fixes production errors.",
    47800,
    7000000,
    150000,
  ],
];
for (const [id, name, sector, desc, mrr, valuation, allocation] of fixtures)
  db.prepare(
    "INSERT OR IGNORE INTO shared_rounds(id,owner,client_key,name,sector,description,mrr,valuation,allocation,listed) VALUES(?,?,?,?,?,?,?,?,?,1)",
  ).run(
    "demo-" + id,
    "demo-issuer",
    id,
    name,
    sector,
    desc,
    mrr,
    valuation,
    allocation,
  );
function prepared(sql, values = []) {
  const run = () => db.prepare(sql).run(...values);
  return {
    bind: (...v) => prepared(sql, v),
    first: () => db.prepare(sql).get(...values) || null,
    all: () => ({ results: db.prepare(sql).all(...values) }),
    run: () => ({ meta: { changes: Number(run().changes) } }),
  };
}
const DB = {
  prepare: prepared,
  batch(queries) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const r = queries.map((q) => q.run());
      db.exec("COMMIT");
      return r;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  },
};
for await (const line of createInterface({ input: process.stdin })) {
  try {
    const q = JSON.parse(line),
      headers = new Headers(q.headers);
    if (q.email) {
      headers.set("oai-authenticated-user-id", q.email);
      headers.set("oai-authenticated-user-email", q.email);
    }
    const req = new Request(q.url, {
      method: q.method,
      headers,
      ...(q.method === "POST" ? { body: q.body } : {}),
    });
    let res;
    if (req.method === 'GET' && new URL(req.url).pathname === '/api/valuations') {
      const {publicValuationIndex} = await import('./valuation-index.mjs');
      res = Response.json(publicValuationIndex(), {headers: {'Cache-Control': 'no-cache'}});
    } else {
      res = await market.fetch(req, { DB });
    }
    process.stdout.write(
      JSON.stringify({
        status: res.status,
        headers: Object.fromEntries(res.headers),
        body: Buffer.from(await res.arrayBuffer()).toString("base64"),
      }) + "\n",
    );
  } catch (e) {
    process.stdout.write(
      JSON.stringify({
        status: 500,
        headers: {},
        body: Buffer.from("Exchange unavailable").toString("base64"),
      }) + "\n",
    );
  }
}
