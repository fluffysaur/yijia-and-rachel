// Push website RSVP / sent state (issue #4) and table edits (issue #5) for synced guests to Notion.
// Rows are flagged notion_sync_pending before writing and cleared on success, so anything
// left flagged after a Notion failure is retried by the admin "Sync from Notion" apply.
import { fetchNotionPage, readNotionConfig, updateNotionPage } from "./notionClient.js";
import { buildNotionUpdate, buildTableUpdate } from "./notionWriteback.js";
import { chunk, selectAll } from "./paged.js";

const guestColumns =
    "id,invite_group_id,notion_page_id,church_attending,dinner_attending,dietary_preference,table_name,notion_sync_pending";

/** Paged select, split into `.in()` chunks when `ids` is given (null means no id filter). */
async function selectIn(supabase, table, columns, column, ids, refine = (query) => query) {
    if (!ids) return selectAll(supabase, table, columns, refine);
    const pages = await Promise.all(
        chunk(ids).map((part) => selectAll(supabase, table, columns, (query) => refine(query.in(column, part)))),
    );
    return pages.flat();
}

async function loadTargets(supabase, { groupIds, guestIds, pendingOnly }) {
    const refine = (query) => {
        let next = query.not("notion_page_id", "is", null);
        if (groupIds && guestIds) next = next.in("id", guestIds);
        if (pendingOnly) next = next.eq("notion_sync_pending", true);
        return next;
    };
    const rows = groupIds
        ? await selectIn(supabase, "invite_guests", guestColumns, "invite_group_id", groupIds, refine)
        : await selectIn(supabase, "invite_guests", guestColumns, "id", guestIds, refine);
    // +1 / kid slots ("<page>:plus_one:1") have no Notion page of their own.
    const guests = rows.filter((guest) => !String(guest.notion_page_id).includes(":"));
    if (!guests.length) return { guests: [], groups: new Map(), answered: new Set() };

    const ids = [...new Set(guests.map((guest) => guest.invite_group_id))];
    const [groups, responses] = await Promise.all([
        selectIn(supabase, "invite_groups", "id,invited_at", "id", ids),
        selectIn(supabase, "rsvp_responses", "id,invite_group_id,source", "invite_group_id", ids),
    ]);

    return {
        guests,
        groups: new Map(groups.map((group) => [group.id, group])),
        // Notion-sourced RSVPs came from Notion, so there is nothing to write back for them.
        answered: new Set(
            responses.filter((row) => (row.source ?? "site") === "site").map((row) => row.invite_group_id),
        ),
    };
}

async function setPending(supabase, ids, pending) {
    for (const part of chunk(ids)) {
        const { error } = await supabase.from("invite_guests").update({ notion_sync_pending: pending }).in("id", part);
        if (error) throw error;
    }
}

/**
 * Write the current website state of synced guests to Notion.
 * Pass groupIds to push specific invites, guestIds for specific guests, or pendingOnly to retry
 * earlier failures. includeTable also writes table_name: only for explicit table edits and their
 * retries, since otherwise Notion owns the table and the website copy may be stale.
 * pages (Map of page id -> Notion page) skips re-fetching pages the caller already has.
 * Returns null when Notion is not configured.
 */
export async function pushToNotion(
    supabase,
    { groupIds = null, guestIds = null, pendingOnly = false, includeTable = false, pages = null, fetchImpl = fetch } = {},
) {
    const config = readNotionConfig();
    if (!config) return null;

    const { guests, groups, answered } = await loadTargets(supabase, { groupIds, guestIds, pendingOnly });
    const result = { updated: 0, unchanged: 0, failed: 0, errors: [] };
    if (!guests.length) return result;

    await setPending(
        supabase,
        guests.filter((guest) => !guest.notion_sync_pending).map((guest) => guest.id),
        true,
    );

    const done = [];
    for (const guest of guests) {
        try {
            const page = pages?.get(guest.notion_page_id) ?? (await fetchNotionPage(config, guest.notion_page_id, fetchImpl));
            const rsvpUpdate = buildNotionUpdate({
                guest: {
                    churchAttending: Boolean(guest.church_attending),
                    dinnerAttending: Boolean(guest.dinner_attending),
                    dietaryPreference: guest.dietary_preference ?? "",
                },
                hasRsvp: answered.has(guest.invite_group_id),
                invited: Boolean(groups.get(guest.invite_group_id)?.invited_at),
                page,
            });
            const tableUpdate = includeTable ? buildTableUpdate(guest.table_name, page) : null;
            const update = rsvpUpdate || tableUpdate ? { ...rsvpUpdate, ...tableUpdate } : null;
            if (update) {
                await updateNotionPage(config, guest.notion_page_id, update, fetchImpl);
                result.updated += 1;
            } else {
                result.unchanged += 1;
            }
            done.push(guest.id);
        } catch (error) {
            result.failed += 1;
            result.errors.push(error instanceof Error ? error.message : String(error));
        }
    }

    await setPending(supabase, done, false);
    return result;
}

/** Fire-and-log wrapper for request handlers: a Notion problem must never fail the caller. */
export async function pushToNotionSafely(supabase, options) {
    try {
        return await pushToNotion(supabase, options);
    } catch (error) {
        console.error("Notion write-back failed", error);
        return { updated: 0, unchanged: 0, failed: 0, errors:[error instanceof Error ? error.message : String(error)] };
    }
}
