import { writeFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [destination, databaseId, stage, projectName = "maipick-gongfpp"] = process.argv.slice(2);
if (!destination || !/^[0-9a-f-]{36}$/.test(databaseId ?? "") || !["preview", "production", "local"].includes(stage)
  || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(projectName)) {
  throw new Error("Use: node deploy/cloudflare/configure.mjs RELEASE_DIRECTORY D1_DATABASE_ID local|preview|production [PAGES_PROJECT]");
}
const root = resolve(destination);
const apiName = "maipick-api" + (stage === "production" ? "" : "-" + stage);
const compatibility_date = "2026-10-30";
const main = fileURLToPath(new URL("./api.mjs", import.meta.url));
const database_name = "maipick" + (stage === "production" ? "" : "-" + stage);
const worker = {
  name: apiName,
  main: relative(root, main).replace(/\\/g, "/"),
  compatibility_date,
  workers_dev: false,
  preview_urls: false,
  vars: { SHARE_ORIGIN: "https://maieat.gongfpp.com" },
  d1_databases: [{ binding: "DB", database_name, database_id: databaseId }],
  durable_objects: { bindings: [{ name: "API", class_name: "MaiPickApi" }] },
  migrations: [{ tag: "v1", new_sqlite_classes: ["MaiPickApi"] }],
};
const pages = {
  name: projectName,
  pages_build_output_dir: "./cloudflare",
  compatibility_date,
  vars: { EDGE_ORIGIN: "https://maipick-xyanfenn.edgeone.cool" },
  durable_objects: { bindings: [{ name: "API", class_name: "MaiPickApi", script_name: apiName }] },
};
for (const [name, value] of [["wrangler.worker.json", worker], ["wrangler.json", pages]]) {
  await writeFile(resolve(root, name),
    JSON.stringify(value, null, 2) + "\n");
}
