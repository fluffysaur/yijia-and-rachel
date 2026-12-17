// Fails if any server-only dinner detail appears in the built site (JS, CSS, HTML, source maps).
// Failure output names the field only, never the value. Run after `pnpm run build`.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { readSeedSections } from "./siteContentSeed.mjs";

// The dinner copy lives only in the seed migration and the database, never in the site bundle.
const dinnerEvent = readSeedSections().dinner;

const distDir = new URL("../dist", import.meta.url).pathname;
// Skipped: id is a generic token, date is shared with the public ceremony, and the title is a
// generic label that RSVP and admin screens also use ("Dinner Banquet"), so it would always match.
const skippedFields = new Set(["id", "date", "title"]);

function* files(dir) {
    for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) yield* files(path);
        else if (/\.(js|mjs|css|html|map|json|txt|svg|webmanifest)$/.test(name)) yield path;
    }
}

let contents;
try {
    contents = [...files(distDir)].map((path) => ({ path, text: readFileSync(path, "utf8") }));
} catch {
    console.error("dist/ not found: run `pnpm run build` first.");
    process.exit(2);
}

const leaks = [];
for (const [field, value] of Object.entries(dinnerEvent)) {
    if (skippedFields.has(field) || typeof value !== "string") continue;
    // Match the value as written and as it would appear inside a JSON string.
    const needles = new Set([value, JSON.stringify(value).slice(1, -1)]);
    const hit = contents.find(({ text }) => [...needles].some((needle) => text.includes(needle)));
    if (hit) leaks.push(`${field} (in ${hit.path.slice(distDir.length + 1)})`);
}

if (leaks.length) {
    console.error(`Dinner details found in the built site: ${leaks.join(", ")}`);
    process.exit(1);
}
console.log(`No dinner details in the built site (${contents.length} files checked).`);
