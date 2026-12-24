import { readdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("docs", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js" && f.name !== ".nojekyll")
  .map(
    (f) =>
      "./" +
      (f.parentPath + "/" + f.name)
        .replaceAll("\\", "/")
        .replace(/^docs\//, ""),
  );
const hash = createHash("sha256");
for (const name of files) hash.update(readFileSync("docs/" + name));
hash.update(readFileSync("scripts/worker.js"));
const name = "atlas-trip-" + hash.digest("hex").slice(0, 12);
writeFileSync("docs/.nojekyll", "");
writeFileSync(
  "docs/sw.js",
  "const version=" +
    JSON.stringify(name) +
    ",files=" +
    JSON.stringify(files) +
    ";" +
    readFileSync("scripts/worker.js", "utf8"),
);
