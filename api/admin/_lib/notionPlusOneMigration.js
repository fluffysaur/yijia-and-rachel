// Pure planning for the one-off "+1 checkboxes" Notion migration (issue #27), used by
// scripts/notion-plus-one-migrate.mjs. Reports counts only, never guest names.

export const plusOneColumns = {
  "Church +1": "checkbox",
  "Dinner +1": "checkbox",
  "Plus One Name": "rich_text",
};

const legacyColumns = { "Church +1": "Church +1s", "Dinner +1": "Dinner +1s" };

function legacyCount(property) {
  const value = Number(property?.number ?? 0);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Columns to add to the data source, or the names of existing columns with the wrong type
 * (the migration must stop rather than overwrite them).
 */
export function planColumns(dataSource) {
  const existing = dataSource?.properties ?? {};
  const add = {};
  const conflicts = [];
  for (const [name, type] of Object.entries(plusOneColumns)) {
    const current = existing[name];
    if (!current) add[name] = { [type]: {} };
    else if (current.type !== type) conflicts.push(`${name} (is ${current.type}, needs ${type})`);
  }
  return { add, conflicts };
}

/**
 * Checkbox writes for each page. A row with an old count of 2 or more is skipped whole: one
 * checkbox can't hold it, so the admin splits it in Notion (sync keeps the old count meanwhile).
 */
export function planPageUpdates(pages) {
  const counts = { rows: pages.length, toTick: 0, skippedMultiple: 0, unchanged: 0 };
  const updates = [];
  for (const page of pages) {
    const props = page.properties ?? {};
    const olds = Object.values(legacyColumns).map((column) => legacyCount(props[column]));
    if (olds.some((value) => value >= 2)) {
      counts.skippedMultiple += 1;
      continue;
    }
    const properties = {};
    for (const [column, legacy] of Object.entries(legacyColumns)) {
      if (legacyCount(props[legacy]) === 1 && !props[column]?.checkbox) properties[column] = { checkbox: true };
    }
    if (Object.keys(properties).length) {
      counts.toTick += 1;
      updates.push({ pageId: String(page.id), properties });
    } else {
      counts.unchanged += 1;
    }
  }
  return { updates, counts };
}
