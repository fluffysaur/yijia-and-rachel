// Which invites have a Notion edit the website has not settled yet (issue #114): a push held back
// because Notion changed first, a conflict or a removed page found by the Sync review. The ids live
// in one site_settings row, so the guest list editor can mark them without reading Notion on every load.

export const NOTION_CHANGED_SETTING_KEY = "notion_changed_groups";

/** Invite group ids currently marked "Notion changed". Empty when unreadable: the marker is advisory. */
export async function readNotionChangedIds(supabase) {
  try {
    const { data, error } = await supabase.from("site_settings").select("key,value").eq("key", NOTION_CHANGED_SETTING_KEY);
    if (error) return new Set();
    const parsed = JSON.parse(data?.[0]?.value ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

/**
 * Update the marked set: `replace` swaps it whole, otherwise `add` and `remove` adjust it.
 * Writes only when the set changes, and never throws: a marker problem must not fail a save or a sync.
 */
export async function updateNotionChangedIds(supabase, { add = [], remove = [], replace = null } = {}) {
  try {
    const current = await readNotionChangedIds(supabase);
    const next = replace ? new Set(replace.map(String)) : new Set(current);
    if (!replace) {
      for (const id of remove) next.delete(String(id));
      for (const id of add) next.add(String(id));
    }
    if (next.size === current.size && [...next].every((id) => current.has(id))) return;
    const { error } = await supabase
      .from("site_settings")
      .upsert(
        { key: NOTION_CHANGED_SETTING_KEY, value: JSON.stringify([...next].sort()), updated_at: new Date().toISOString() },
        { onConflict: "key" },
      );
    if (error) throw error;
  } catch (error) {
    console.error("Notion changed marker not saved", error);
  }
}
