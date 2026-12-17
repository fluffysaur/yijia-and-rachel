// Shared by the invite routes: save order changes, then push the affected invites to Notion in the
// background. A push that fails leaves the invites flagged notion_sync_pending (shown as "Not saved
// to Notion" with a Retry); it never fails the website save.
import { loadCategoryPages, pushToNotionSafely } from "./notionPush.js";
import { cleanCategory, placeInCategory } from "./inviteOrder.js";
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

/** Push invites after a website save; `category` lets a renumber read that category's pages in one query. */
export async function pushInvites(supabase, groupIds, { category, hasCategory = false, pendingOnly = false } = {}) {
  const ids = [...new Set(groupIds)];
  const pages = hasCategory && ids.length > 1 ? await loadCategoryPages(cleanCategory(category)) : null;
  const result = await pushToNotionSafely(supabase, {
    groupIds: ids,
    pendingOnly,
    includePlusOneName: true,
    includeStructure: true,
    pages: pages?.size ? pages : null,
  });
  return {
    notionPending: Boolean(result && (result.failed > 0 || result.errors.length > 0 || result.remaining > 0 || result.deferred > 0)),
  };
}
