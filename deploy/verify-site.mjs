import { readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

const site = "https://maieat.gongfpp.com";
const paths = ["/", "/en/", "/ja/"];
const assets = new Map();
const entries = new Map();
for (const path of paths) {
  const html = await readFile(`dist${path}index.html`, "utf8");
  const refs = [...html.matchAll(/(?:src|href)="(\/assets\/index-[\w-]+\.(?:js|css))"/g)].map(match => match[1]);
  if (!refs.some(ref => ref.endsWith(".js")) || !refs.some(ref => ref.endsWith(".css"))) {
    throw new Error(`Missing build references for ${path}`);
  }
  entries.set(path, refs);
  for (const ref of refs) {
    if (!assets.has(ref)) assets.set(ref, await readFile("dist" + ref));
  }
}

async function get(path) {
  const response = await fetch(site + path, {
    signal: AbortSignal.timeout(10000), redirect: "error", cache: "no-store",
  });
  if (response.status !== 200) throw new Error(`${path} returned ${response.status}`);
  return response;
}

// Pages can acknowledge an upload before the production domain switches builds.
const deadline = Date.now() + 10 * 60_000;
while (true) {
  try {
    await Promise.all(paths.map(async path => {
      const html = await (await get(path)).text();
      for (const ref of entries.get(path)) {
        if (!html.includes('"' + ref + '"')) throw new Error(`${path} does not reference ${ref}`);
      }
    }));
    await Promise.all([...assets].map(async ([ref, expected]) => {
      const actual = Buffer.from(await (await get(ref)).arrayBuffer());
      if (!actual.equals(expected)) throw new Error(`Content mismatch for ${ref}`);
    }));
    console.log("Production entries and assets match:", ...paths, ...assets.keys());
    break;
  } catch (error) {
    if (Date.now() >= deadline) throw error;
    console.warn(error.message, "Retrying in 15 seconds.");
    await wait(15000);
  }
}
