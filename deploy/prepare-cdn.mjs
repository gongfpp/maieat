import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const [platform, destination, origin] = process.argv.slice(2);
const endpoint = origin ? new URL(origin) : null;
if (!["edgeone", "cloudflare"].includes(platform) || !destination || (platform === "edgeone" &&
  (!endpoint || endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash))) {
  throw new Error("Use: node deploy/prepare-cdn.mjs edgeone|cloudflare OUTPUT_DIRECTORY [EDGEONE_API_ORIGIN]");
}
const output = resolve(destination);
await mkdir(output, { recursive: false });
await cp("dist", output, { recursive: true });

if (platform === "edgeone") {
  const forward = await readFile("deploy/gateway/forward.mjs", "utf8");
  const backend = JSON.stringify(origin);
  await cp("deploy/gateway/edgeone.json", resolve(output, "edgeone.json"));
  const routes = resolve(output, "edge-functions/api");
  await mkdir(routes, { recursive: true });
  await writeFile(resolve(routes, "[[default]].js"), `${forward}
export function onRequest(context) {
  return forwardApi(context.request, ${backend});
}
`);
  await writeFile(resolve(output, "package.json"), JSON.stringify({ name: "maieat", private: true, type: "module" }));
} else {
  await writeFile(resolve(output, "_headers"), [
    "/*",
    "  X-Content-Type-Options: nosniff",
    "  X-Frame-Options: SAMEORIGIN",
    "  Referrer-Policy: strict-origin-when-cross-origin",
    "  Permissions-Policy: camera=(), microphone=(), geolocation=()",
    "",
    "/assets/*",
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
    "/catalog/*",
    "  Cache-Control: public, max-age=3600, stale-while-revalidate=86400",
    "",
  ].join("\n"));
  await writeFile(resolve(output, "_routes.json"), JSON.stringify({
    version: 1, include: ["/api/*", "/s/*"], exclude: [],
  }));
  await cp("deploy/cloudflare/pages.js", resolve(output, "_worker.js"));
}
