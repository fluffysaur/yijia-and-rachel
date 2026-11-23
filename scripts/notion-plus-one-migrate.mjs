#!/usr/bin/env node
// One-off Notion migration for issue #27: add "Church +1" / "Dinner +1" checkboxes and a
// "Plus One Name" text column, then tick each checkbox where the old count is exactly 1.
// Rows with an old count of 2+ are skipped (split them in Notion by hand).
//
// Dry run (default):  node --env-file=.env.local scripts/notion-plus-one-migrate.mjs
// Write to Notion:    node --env-file=.env.local scripts/notion-plus-one-migrate.mjs --apply
//
// Reads NOTION_TOKEN and NOTION_GUEST_DATA_SOURCE_ID from the environment. Prints counts only.
import {
  fetchNotionDataSource,
  fetchNotionGuestPages,
  readNotionConfig,
  updateNotionDataSource,
  updateNotionPage,
} from "../api/admin/_lib/notionClient.js";
import { planColumns, planPageUpdates } from "../api/admin/_lib/notionPlusOneMigration.js";

// Notion allows about 3 requests a second per integration.
const pause = () => new Promise((resolve) => setTimeout(resolve, 350));

async function main() {
  const apply = process.argv.includes("--apply");
  const config = readNotionConfig();
  if (!config) throw new Error("Set NOTION_TOKEN and NOTION_GUEST_DATA_SOURCE_ID.");

  const columns = planColumns(await fetchNotionDataSource(config));
  if (columns.conflicts.length) {
    throw new Error(`Columns already exist with the wrong type: ${columns.conflicts.join("; ")}`);
  }
  const { updates, counts } = planPageUpdates(await fetchNotionGuestPages(config));
  const added = Object.keys(columns.add);

  console.log(apply ? "Applying to Notion." : "Dry run (pass --apply to write).");
  console.log(`Columns to add: ${added.length ? added.join(", ") : "none"}`);
  console.log(`Rows: ${counts.rows}`);
  console.log(`Rows to tick: ${counts.toTick}`);
  console.log(`Rows skipped (an old +1 count of 2 or more; split by hand): ${counts.skippedMultiple}`);
  console.log(`Rows unchanged: ${counts.unchanged}`);
  if (!apply) return;

  if (added.length) await updateNotionDataSource(config, columns.add);
  let written = 0;
  let failed = 0;
  for (const update of updates) {
    try {
      await updateNotionPage(config, update.pageId, update.properties);
      written += 1;
    } catch {
      failed += 1;
    }
    await pause();
  }
  console.log(`Rows written: ${written}, failed: ${failed}${failed ? " (re-run to retry; it is idempotent)" : ""}`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
