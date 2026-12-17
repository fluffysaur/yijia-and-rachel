// Shared by the invite routes: save order changes, then flag the affected invites notion_sync_pending
// (shown as "Not in Notion yet"). Nothing is sent to Notion until the admin presses "Update Notion".
import { markNotionPending } from "./notionPush.js";
import { placeInCategory } from "./inviteOrder.js";
import { selectAll } from "./paged.js";

/** Put invite `id` at `position` of `category`, renumbering only that category. Returns the changed ids. */
export async function moveInvite(supabase, id, category, position) {
  const rows = await selectAll(supabase, "invite_groups", "id,sort_order", (query) =>
    category === null ? query.is("category", null) : query.eq("category", category),
  );
  const changes = placeInCategory(rows, id, position);
  for (const change of changes) {
    const { error } = await supabase.from("invite_groups").update({ sort_order: change.sort_order }).eq("id", change.id);
    if (error) throw error;
  }
  return changes.map((change) => change.id);
}

/** Flag a saved invite, and any invites its move renumbered, as waiting for the next Notion update. */
export async function markInvitesPending(supabase, id, movedIds = []) {
  const renumbered = [...new Set(movedIds)].filter((movedId) => movedId !== id);
  await markNotionPending(supabase, { groupIds: renumbered, touch: false });
  return { notionPending: await markNotionPending(supabase, { groupIds: [id] }) };
}
