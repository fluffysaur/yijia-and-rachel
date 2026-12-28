// Push website RSVP / sent state (issue #4) and table edits (issue #5) for synced guests to Notion.
// Website saves never write to Notion themselves: they flag rows notion_sync_pending (markNotionPending),
// and the admin's "Update Notion" button or a Notion Sync pushes everything flagged. The flag is cleared
// on success, so anything Notion refused stays waiting for the next press.
// A page edited in Notion since we last saw it is not overwritten: the guest stays pending and
// the next sync review shows it as a conflict for the admin to settle (issue #28). Since #114 that
// holds the whole write, structure included, and marks the invite "Notion changed". Only a Sort-only
// write goes through: the website's order always wins.
// With includeStructure (issue #91, after the cutover) the website also owns each invite's name,
// category, order (Sort), invited events and +1 / kid slots: new invites get a Notion page, changed
// ones are updated in place, and removed ones are archived (see archiveGroupPages).
import { CUTOVER_SETTING_KEY } from "./guestListOwnership.js";
import { updateNotionChangedIds } from "./notionChanged.js";
import {
    archiveNotionPage,
    createNotionPage,
    fetchNotionDataSource,
    fetchNotionPage,
    notionTiming,
    readNotionConfig,
    updateNotionDataSource,
    updateNotionPage,
} from "./notionClient.js";
import {
    buildKidsNamesUpdate,
    buildNotionUpdate,
    buildPlusOneNameUpdate,
    buildStructureUpdate,
    buildTableUpdate,
    desiredStructure,
    pickHost,
} from "./notionWriteback.js";
import { chunk, forEachConcurrent, selectAll } from "./paged.js";

/**
 * Someone from a general link with nothing confirmed, only a request (issue #172). Requests stay out of Notion
 * until approved. Reads use "*" where this matters: the request columns may not exist yet, and naming them would fail.
 */
export function onlyRequested(row) {
    return !row.church_attending && !row.dinner_attending && Boolean(row.church_request || row.dinner_request);
}

/** Whether the Notion page was edited after the edit time the website last saw for it. */
function editedInNotionSince(page, guest) {
    const edited = page?.last_edited_time;
    const seen = guest.notion_last_edited_at;
    return Boolean(edited && seen) && Date.parse(edited) > Date.parse(seen);
}

/** Whether a page write has anything beyond Sort, which never counts as a Notion edit to protect. */
function writesBeyondSort(write) {
    return Boolean(write) && Object.keys(write).some((name) => name !== "Sort");
}

/** Paged select, split into `.in()` chunks when `ids` is given (null means no id filter). */
async function selectIn(supabase, table, columns, column, ids, refine = (query) => query) {
    if (!ids) return selectAll(supabase, table, columns, refine);
    const pages = await Promise.all(
        chunk(ids).map((part) => selectAll(supabase, table, columns, (query) => refine(query.in(column, part)))),
    );
    return pages.flat();
}

/** Host Notion page id -> the website name (custom_name) of its first +1 slot. */
async function loadPlusOneNames(supabase, guests) {
    const slotKeys = guests.map((guest) => `${guest.notion_page_id}:plus_one:1`);
    const slots = await selectIn(supabase, "invite_guests", "*", "notion_page_id", slotKeys);
    return new Map(
        slots.map((slot) => [
            String(slot.notion_page_id).split(":")[0],
            onlyRequested(slot) ? null : (slot.custom_name ?? null),
        ]),
    );
}

/**
 * Host guest id -> the website names of its child slots, for hosts with at least one named child. With
 * `includeUnlinked`, children added on the website that have no Notion key yet count too.
 */
async function loadKidsNames(supabase, guests, includeUnlinked) {
    const groupIds = [...new Set(guests.map((guest) => guest.invite_group_id))];
    const rows = await selectIn(supabase, "invite_guests", "*", "invite_group_id", groupIds, (query) =>
        query.eq("slot_type", "child"),
    );
    const kids = rows.filter((kid) => !onlyRequested(kid));
    kids.sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
    const names = new Map();
    for (const guest of guests) {
        const own = kids.filter(
            (kid) =>
                kid.invite_group_id === guest.invite_group_id &&
                (kid.notion_page_id
                    ? String(kid.notion_page_id).split(":")[0] === guest.notion_page_id
                    : includeUnlinked),
        );
        if (own.some((kid) => kid.custom_name?.trim())) names.set(guest.id, own.map((kid) => kid.custom_name));
    }
    return names;
}

const structureGuestColumns = "id,invite_group_id,name,is_plus_one,slot_type,sort_order,church_invited,dinner_invited,custom_name,notion_page_id";

async function loadTargets(supabase, { groupIds, guestIds, pendingOnly, includeStructure }) {
    const refine = (query) => {
        // Structure pushes also cover invites created on the website, whose host has no page yet.
        let next = includeStructure ? query : query.not("notion_page_id", "is", null);
        if (groupIds && guestIds) next = next.in("id", guestIds);
        if (pendingOnly) next = next.eq("notion_sync_pending", true);
        return next;
    };
    const rows = groupIds
        ? await selectIn(supabase, "invite_guests", "*", "invite_group_id", groupIds, refine)
        : await selectIn(supabase, "invite_guests", "*", "id", guestIds, refine);
    // +1 / kid slots ("<page>:plus_one:1") have no Notion page of their own. A main guest who has only asked
    // for a place gets no page until the couple approve it.
    let guests = rows.filter(
        (guest) =>
            !String(guest.notion_page_id ?? "").includes(":") && (guest.notion_page_id || !onlyRequested(guest)),
    );
    const none = { guests: [], groups: new Map(), answered: new Set(), groupGuests: new Map() };
    if (!guests.length) return none;

    const ids = [...new Set(guests.map((guest) => guest.invite_group_id))];
    const [groups, responses, allGuests] = await Promise.all([
        selectIn(supabase, "invite_groups", "id,invited_at,group_name,category,sort_order", "id", ids),
        selectIn(supabase, "rsvp_responses", "id,invite_group_id,source", "invite_group_id", ids),
        includeStructure
            ? selectIn(supabase, "invite_guests", structureGuestColumns, "invite_group_id", ids)
            : Promise.resolve([]),
    ]);
    const groupGuests = new Map();
    for (const guest of allGuests) {
        groupGuests.set(guest.invite_group_id, [...(groupGuests.get(guest.invite_group_id) ?? []), guest]);
    }
    if (includeStructure) {
        // Only an invite's main guest stands for its Notion page.
        guests = guests.filter(
            (guest) => guest.notion_page_id || pickHost(groupGuests.get(guest.invite_group_id) ?? [])?.id === guest.id,
        );
        if (!guests.length) return none;
    }

    return {
        guests,
        groups: new Map(groups.map((group) => [group.id, group])),
        groupGuests,
        // Notion-sourced RSVPs came from Notion, so there is nothing to write back for them.
        answered: new Set(
            responses.filter((row) => (row.source ?? "site") === "site").map((row) => row.invite_group_id),
        ),
    };
}

/** Whether the one-time cutover has run: only then does the website own the guest list structure. */
async function readCutover(supabase) {
    const { data, error } = await supabase.from("site_settings").select("key,value").eq("key", CUTOVER_SETTING_KEY);
    if (error) throw error;
    return Boolean(data?.[0]?.value);
}

const websiteColumns = { Sort: { number: { format: "number" } }, "Kids Names": { rich_text: {} } };

/** Make sure the Notion data source has the columns the website writes (`names`, from websiteColumns). */
async function ensureColumns(config, names, fetchImpl) {
    const source = await fetchNotionDataSource(config, fetchImpl);
    const missing = names.filter((name) => !source?.properties?.[name]);
    if (!missing.length) return;
    await updateNotionDataSource(config, Object.fromEntries(missing.map((name) => [name, websiteColumns[name]])), fetchImpl);
}

/**
 * Point the invite's Notion key and its slots at its page: contiguous "<page>:<slot>:<n>" keys for its +1 / kid slots, so a later sync matches them instead
 * of adding duplicates.
 */
async function linkGroupToPage(supabase, group, guests, host, pageId) {
    const slots = guests.filter((guest) => guest !== host && (guest.is_plus_one || guest.slot_type !== "guest"));
    const updates = [];
    for (const type of ["plus_one", "child"]) {
        slots
            .filter((slot) => (slot.slot_type ?? "plus_one") === type)
            .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
            .forEach((slot, index) => {
                const key = `${pageId}:${type}:${index + 1}`;
                if (slot.notion_page_id !== key) updates.push({ id: slot.id, values: { notion_page_id: key } });
            });
    }
    // Lowest keys first so a slot taking a vacated key never collides with the one leaving it.
    for (const { id, values } of updates.sort((a, b) => String(a.values.notion_page_id).localeCompare(String(b.values.notion_page_id)))) {
        const { error } = await supabase.from("invite_guests").update(values).eq("id", id);
        if (error) throw error;
    }
    const { error } = await supabase
        .from("invite_groups")
        .update({ notion_group_key: `solo:${pageId}` })
        .eq("id", group.id)
        .is("notion_group_key", null);
    if (error) throw error;
}

async function setPending(supabase, ids) {
    for (const part of chunk(ids)) {
        const { error } = await supabase.from("invite_guests").update({ notion_sync_pending: true }).in("id", part);
        if (error) throw error;
    }
}

/**
 * Clear the flag of pushed guests, unless the row was saved again after this push read it: that newer
 * edit has not been sent, so it keeps waiting.
 */
async function clearPushed(supabase, guests) {
    await forEachConcurrent(guests, async (guest) => {
        const query = supabase.from("invite_guests").update({ notion_sync_pending: false }).eq("id", guest.id);
        const { error } = await (guest.updated_at ? query.eq("updated_at", guest.updated_at) : query);
        if (error) throw error;
    });
}

/**
 * Flag saved invites (groupIds) or guests (guestIds) as waiting for the next Notion update. `touch`
 * stamps the rows as edited now; leave it off for invites that were only renumbered, so they don't look
 * newer than a real Notion edit. Returns whether anything is waiting (false when Notion is not configured).
 */
export async function markNotionPending(supabase, { groupIds = null, guestIds = null, touch = true }) {
    if (!readNotionConfig() || !(groupIds ?? guestIds)?.length) return false;
    const { guests } = await loadTargets(supabase, {
        groupIds,
        guestIds,
        pendingOnly: false,
        includeStructure: await readCutover(supabase),
    });
    const values = { notion_sync_pending: true, ...(touch ? { updated_at: new Date().toISOString() } : {}) };
    for (const part of chunk(guests.map((guest) => guest.id))) {
        const { error } = await supabase.from("invite_guests").update(values).in("id", part);
        if (error) throw error;
    }
    return guests.length > 0;
}

function buildGuestUpdate(guest, page, { answered, groups, plusOneNames, kidsNames, includeTable, includePlusOneName }) {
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
    const nameUpdate = includePlusOneName ? buildPlusOneNameUpdate(plusOneNames.get(guest.notion_page_id), page) : null;
    const kidsUpdate = buildKidsNamesUpdate(kidsNames.get(guest.id), page);
    const merged = { ...rsvpUpdate, ...tableUpdate, ...nameUpdate, ...kidsUpdate };
    const update = Object.keys(merged).length ? merged : null;
    return { rsvpUpdate, update };
}

/**
 * Write the current website state of synced guests to Notion.
 * includePlusOneName also writes each host's +1 name (custom_name) to "Plus One Name" and its kids'
 * names to "Kids Names" (adding that column to Notion if it is missing): for RSVP
 * and admin edits, and from the sync after it has pulled Notion's names in.
 * Pass groupIds to push specific invites, guestIds for specific guests, or pendingOnly to retry
 * earlier failures. includeTable also writes table_name: only for explicit table edits and their
 * retries, since otherwise Notion owns the table and the website copy may be stale.
 * includeStructure (issue #91) also writes each invite's name, category, Sort, invited events and
 * slots, and creates the Notion page of an invite that has none; it only applies once the cutover
 * has run. Those writes are throttled to gapMs apart and stop after budgetMs: invites not reached
 * stay pending (result.remaining) for a retry.
 * pages (Map of page id -> Notion page) skips re-fetching pages the caller already has.
 * Returns null when Notion is not configured.
 */
export async function pushToNotion(
    supabase,
    {
        groupIds = null,
        guestIds = null,
        pendingOnly = false,
        includeTable = false,
        includePlusOneName = false,
        includeStructure = false,
        pages = null,
        gapMs = 340,
        budgetMs = 25000,
        fetchImpl = fetch,
    } = {},
) {
    const config = readNotionConfig();
    if (!config) return null;

    const structure = includeStructure && (await readCutover(supabase));
    const { guests, groups, answered, groupGuests } = await loadTargets(supabase, {
        groupIds,
        guestIds,
        pendingOnly,
        includeStructure: structure,
    });
    const result = { updated: 0, unchanged: 0, deferred: 0, failed: 0, errors: [] };
    if (!guests.length) return result;
    const plusOneNames = includePlusOneName ? await loadPlusOneNames(supabase, guests) : new Map();
    const kidsNames = includePlusOneName ? await loadKidsNames(supabase, guests, structure) : new Map();
    const neededColumns = [...(structure ? ["Sort"] : []), ...(kidsNames.size ? ["Kids Names"] : [])];

    await setPending(
        supabase,
        guests.filter((guest) => !guest.notion_sync_pending).map((guest) => guest.id),
    );

    const done = [];
    const doneGroups = new Set();
    const heldGroups = new Set();
    const seen = [];
    const updateContext = { answered, groups, plusOneNames, kidsNames, includeTable, includePlusOneName };
    const started = Date.now();
    const throttled = structure && gapMs > 0;
    let columnsReady = null;
    for (const [index, guest] of guests.entries()) {
        if (structure && Date.now() - started > budgetMs) {
            result.remaining = guests.length - index;
            break;
        }
        if (throttled && index > 0) await notionTiming.sleep(gapMs);
        try {
            let pageId = guest.notion_page_id;
            let created = null;
            let desired = null;
            if (neededColumns.length) {
                columnsReady ??= ensureColumns(config, neededColumns, fetchImpl);
                await columnsReady;
            }
            if (structure) {
                desired = desiredStructure(groups.get(guest.invite_group_id) ?? {}, groupGuests.get(guest.invite_group_id) ?? []);
                if (!pageId) {
                    created = await createNotionPage(config, buildStructureUpdate(desired, null), fetchImpl);
                    pageId = String(created.id);
                    // Linked straight away: a retry must find this page instead of creating another.
                    const { error } = await supabase
                        .from("invite_guests")
                        .update({
                            notion_page_id: pageId,
                            notion_last_edited_at: created.last_edited_time ?? null,
                            notion_last_synced_at: new Date().toISOString(),
                        })
                        .eq("id", guest.id);
                    if (error) throw error;
                    guest.notion_page_id = pageId;
                    guest.notion_last_edited_at = created.last_edited_time ?? null;
                }
            }
            const cachedPage = created ?? pages?.get(pageId);
            let page = cachedPage ?? (await fetchNotionPage(config, pageId, fetchImpl));
            let { rsvpUpdate, update } = buildGuestUpdate(guest, page, updateContext);
            let structureUpdate = desired ? buildStructureUpdate(desired, page) : null;
            const held = () =>
                writesBeyondSort(update || structureUpdate ? { ...update, ...structureUpdate } : null) &&
                editedInNotionSince(page, guest);
            let blocked = held();
            // Cached pages come from earlier in the sync run: re-read before writing "Invited"
            // so a Notion reply entered mid-sync is never overwritten.
            if (!blocked && cachedPage && !created && rsvpUpdate?.RSVP?.status?.name === "Invited") {
                page = await fetchNotionPage(config, pageId, fetchImpl);
                ({ update } = buildGuestUpdate(guest, page, updateContext));
                structureUpdate = desired ? buildStructureUpdate(desired, page) : null;
                blocked = held();
            }
            if (blocked) {
                // Nothing is written, structure included. Left pending: the next sync review decides which side to keep.
                heldGroups.add(guest.invite_group_id);
                result.deferred += 1;
                continue;
            }
            const write = update || structureUpdate ? { ...update, ...structureUpdate } : null;
            if (write) {
                const saved = await updateNotionPage(config, pageId, write, fetchImpl);
                // Our own write bumps Notion's edit time; save it so it never looks like an edit there.
                if (saved?.last_edited_time) seen.push({ id: guest.id, at: saved.last_edited_time });
                result.updated += 1;
            } else {
                result.unchanged += 1;
            }
            if (structure) {
                const rows = groupGuests.get(guest.invite_group_id) ?? [];
                await linkGroupToPage(supabase, groups.get(guest.invite_group_id), rows, rows.find((row) => row.id === guest.id), pageId);
            }
            done.push(guest);
            doneGroups.add(guest.invite_group_id);
        } catch (error) {
            result.failed += 1;
            result.errors.push(error instanceof Error ? error.message : String(error));
        }
    }

    await clearPushed(supabase, done);
    if (structure) {
        await updateNotionChangedIds(supabase, {
            add: [...heldGroups],
            remove: [...doneGroups].filter((id) => !heldGroups.has(id)),
        });
    }
    const now = new Date().toISOString();
    await forEachConcurrent(seen, async ({ id, at }) => {
        const { error } = await supabase
            .from("invite_guests")
            .update({ notion_last_edited_at: at, notion_last_synced_at: now })
            .eq("id", id);
        if (error) throw error;
    });
    return result;
}

/**
 * Move the Notion pages of removed invites to Notion's trash (restorable for 30 days).
 * Call before deleting the invites: when result.failed > 0 keep them, so nothing is lost silently.
 * Returns null when Notion is not configured.
 */
export async function archiveGroupPages(supabase, groupIds, { gapMs = 340, fetchImpl = fetch } = {}) {
    const config = readNotionConfig();
    if (!config) return null;
    const rows = await selectIn(supabase, "invite_guests", "id,notion_page_id", "invite_group_id", groupIds);
    const pageIds = [
        ...new Set(rows.map((row) => String(row.notion_page_id ?? "").split(":")[0]).filter(Boolean)),
    ];
    const result = { archived: 0, failed: 0, errors: [] };
    for (const [index, pageId] of pageIds.entries()) {
        if (gapMs > 0 && index > 0) await notionTiming.sleep(gapMs);
        try {
            await archiveNotionPage(config, pageId, fetchImpl);
            result.archived += 1;
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            // Already in the trash: nothing left to do.
            if (/archived|trash/i.test(message)) result.archived += 1;
            else {
                result.failed += 1;
                result.errors.push(message);
            }
        }
    }
    return result;
}

/** Fire-and-log wrapper for request handlers: a Notion problem must never fail the caller. */
export async function pushToNotionSafely(supabase, options) {
    try {
        return await pushToNotion(supabase, options);
    } catch (error) {
        console.error("Notion write-back failed", error);
        return {
            updated: 0,
            unchanged: 0,
            deferred: 0,
            failed: 0,
            errors: [error instanceof Error ? error.message : String(error)],
        };
    }
}
