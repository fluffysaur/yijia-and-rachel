// Reads the site_content seed migration so the drift test and the bundle check share one parser.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const seedPath = resolve(dirname(fileURLToPath(import.meta.url)), "../supabase/migrations/20261217100100_site_content_seed.sql");

/** The seeded section values keyed by section name, parsed from the $json$ blocks. */
export function readSeedSections() {
    const sql = readFileSync(seedPath, "utf8");
    const sections = {};
    for (const match of sql.matchAll(/'(\w+)',\s*\$json\$([\s\S]*?)\$json\$::jsonb/g)) {
        sections[match[1]] = JSON.parse(match[2]);
    }
    return sections;
}
