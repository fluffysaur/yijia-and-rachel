// Pure helpers for syncing the Notion Guest List into invite_groups / invite_guests.
// One invited Notion row is one invite (an invite_groups row): the main guest plus their +1 and kid slots.
// Field ownership lives in guestListOwnership.js (issue #90). Until the one-time cutover Notion seeds
// everything, including each invite's category and order. After it the website wins every site-owned
// field (names, invites, slots, sent state, RSVP, dietary, table, category, order) and only
// Notion-owned columns flow in. Shared fields edited on both sides since the last sync are still
// reported as conflicts (issue #28); an admin's explicit "Notion" choice is the one way in.
import { attendanceStatus, dietaryFromNotion, needsInvitedStatus, sameDietary } from "./notionWriteback.js";
import { keepSiteFields } from "./guestListOwnership.js";
import { mapInviteGuest, normalizeName } from "./supabase.js";

const slotLabels = { plus_one: "Plus One", child: "Child" };

function plainText(property) {
  const parts = property?.title ?? property?.rich_text ?? [];
  return parts
    .map((part) => part.plain_text ?? "")
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function count(property) {
  const value = Number(property?.number ?? 0);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

// During the switch to "+1" checkboxes (issue #27) both shapes are read. A row the migration
// skipped (old count 2+, checkbox unticked) keeps its old count, so no +1 is silently dropped.
function plusOnes(checkbox, legacyCount) {
  return Math.max(checkbox?.checkbox ? 1 : 0, count(legacyCount));
}

function selectName(property) {
  return property?.select?.name?.trim() || null;
}

function sortNumber(property) {
  const value = property?.number;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** The Notion page id behind a guest's notion_page_id (slots are stored as `<page>:<slot>:<n>`). */
export function notionHostPageId(notionPageId) {
  return notionPageId ? String(notionPageId).split(":")[0] : null;
}

export function parseNotionPage(page) {
  const props = page.properties ?? {};
  return {
    pageId: String(page.id),
    name: plainText(props["Guest Name"]),
    church: Boolean(props.Church?.checkbox),
    dinner: Boolean(props.Dinner?.checkbox),
    churchPlusOnes: plusOnes(props["Church +1"], props["Church +1s"]),
    dinnerPlusOnes: plusOnes(props["Dinner +1"], props["Dinner +1s"]),
    churchKids: count(props["Church Kids"]),
    dinnerKids: count(props["Dinner Kids"]),
    tableName: selectName(props.Table),
    category: selectName(props.Category),
    sortValue: sortNumber(props.Sort),
    rsvpStatus: props.RSVP?.status?.name?.trim() || props.RSVP?.select?.name?.trim() || null,
    plusOneName: plainText(props["Plus One Name"]) || null,
    dietary: dietaryFromNotion(page),
    lastEditedTime: page.last_edited_time ?? null,
  };
}

/** Whether timestamp `a` is later than `b` (false when either is missing). */
function isLater(a, b) {
  return Boolean(a && b) && Date.parse(a) > Date.parse(b);
}

// Notion RSVP statuses that record a reply, and which events they mean the guest attends.
// "Not Sent", "Save-The-Date", "Invited" and the legacy "RSVPed" (no attendance detail) are not replies.
const notionReplies = {
  "Attending Both": { church: true, dinner: true },
  "Church Only": { church: true, dinner: false },
  "Dinner Only": { church: false, dinner: true },
  "Not Attending": { church: false, dinner: false },
};

/** The attendance a Notion RSVP status records, or null when it is not a reply. */
export function notionReply(status) {
  return Object.hasOwn(notionReplies, status ?? "") ? notionReplies[status] : null;
}

/** Notion statuses that mean the invite has gone out (so the website should show it as sent). */
export function notionMarksInvited(status) {
  return status === "Invited" || Boolean(notionReply(status));
}

function buildSlots(row, slotType, churchCount, dinnerCount) {
  const total = Math.max(churchCount, dinnerCount);
  return Array.from({ length: total }, (_, index) => ({
    key: `${row.pageId}:${slotType}:${index + 1}`,
    name: slotLabels[slotType],
    // Notion has one "Plus One Name" per row; it labels the first +1 (blank = unnamed).
    customName: slotType === "plus_one" && index === 0 ? (row.plusOneName ?? null) : null,
    slotType,
    isPlusOne: true,
    churchInvited: row.church && index < churchCount,
    dinnerInvited: row.dinner && index < dinnerCount,
    tableName: row.tableName,
    // Slots have no Notion row of their own, so they follow the host's reply.
    rsvpStatus: row.rsvpStatus ?? null,
  }));
}

/** Turn parsed Notion rows into the invites the website should have, one per invited row. */
export function buildPlannedGroups(rows) {
  const stats = { notionRows: rows.length, notInvited: 0, missingName: 0 };
  const warnings = [];
  const groups = [];
  // Rows arrive in Notion's category then creation order, so a group's order is its position in its category.
  const positionInCategory = new Map();

  for (const row of rows) {
    if (!row.name) {
      stats.missingName += 1;
      continue;
    }
    if (!row.church && !row.dinner) {
      stats.notInvited += 1;
      continue;
    }

    const host = {
      key: row.pageId,
      name: row.name,
      slotType: "guest",
      isPlusOne: false,
      churchInvited: row.church,
      dinnerInvited: row.dinner,
      tableName: row.tableName,
      rsvpStatus: row.rsvpStatus ?? null,
      // Page-level Notion values, used to spot conflicts with website edits.
      notionEditedAt: row.lastEditedTime ?? null,
      notionDietary: row.dietary ?? "",
      notionPlusOneName: row.plusOneName ?? null,
    };
    const slots = [
      ...buildSlots(row, "plus_one", row.churchPlusOnes, row.dinnerPlusOnes),
      ...buildSlots(row, "child", row.churchKids, row.dinnerKids),
    ];
    const category = row.category ?? null;
    const sortOrder = positionInCategory.get(category) ?? 0;
    positionInCategory.set(category, sortOrder + 1);
    groups.push({
      key: `solo:${row.pageId}`,
      groupName: row.name,
      category,
      sortOrder,
      // The Notion "Sort" column, when the row has one; used to spot order edits after the cutover.
      notionSort: row.sortValue ?? null,
      guests: [host, ...slots].map((guest, index) => ({ ...guest, sortOrder: index })),
    });
  }

  if (stats.missingName) {
    warnings.push(`${stats.missingName} Notion row(s) have no Guest Name and were skipped.`);
  }

  return { groups, warnings, stats };
}

function describeGuestChanges(current, next) {
  const changes = [];
  if (current.name !== next.name) changes.push(`name "${current.name}" → "${next.name}"`);
  if (current.churchInvited !== next.churchInvited) {
    changes.push(next.churchInvited ? "church invited" : "church uninvited");
  }
  if (current.dinnerInvited !== next.dinnerInvited) {
    changes.push(next.dinnerInvited ? "dinner invited" : "dinner uninvited");
  }
  if (current.slotType !== next.slotType) changes.push(`now a ${next.slotType.replace("_", " ")} slot`);
  if ((current.tableName ?? null) !== next.tableName) {
    changes.push(next.tableName ? `table "${current.tableName ?? "none"}" → "${next.tableName}"` : "table cleared");
  }
  if (customNameDiffers(current, next)) changes.push(`+1 name "${next.customName}" from Notion`);
  if (next.rsvp && rsvpDiffers(current, next.rsvp)) {
    changes.push(next.rsvp.notionRsvpStatus ? `RSVP "${next.rsvp.notionRsvpStatus}" from Notion` : "Notion RSVP cleared");
  }
  if (dietaryDiffers(current, next)) changes.push(`dietary "${next.dietaryPreference || "none"}" from Notion`);
  return changes;
}

/**
 * Attendance to apply from Notion for one guest, or null to leave the website's answer alone.
 * A Notion reply sets attendance (limited to the events the guest is invited to). A guest whose
 * earlier answer came from Notion and who no longer has a reply there is reset to unanswered.
 */
function notionRsvpFields(planned, current) {
  const reply = notionReply(planned.rsvpStatus);
  if (reply) {
    return {
      notionRsvpStatus: planned.rsvpStatus,
      churchAttending: Boolean(planned.churchInvited && reply.church),
      dinnerAttending: Boolean(planned.dinnerInvited && reply.dinner),
    };
  }
  if (current?.notionRsvpStatus) return { notionRsvpStatus: null, churchAttending: false, dinnerAttending: false };
  return null;
}

function rsvpDiffers(current, rsvp) {
  return (
    (current.notionRsvpStatus ?? null) !== rsvp.notionRsvpStatus ||
    Boolean(current.churchAttending) !== rsvp.churchAttending ||
    Boolean(current.dinnerAttending) !== rsvp.dinnerAttending
  );
}

/** A non-blank Notion +1 name replaces custom_name; a blank one never clears it. */
function customNameDiffers(current, fields) {
  return Boolean(fields.customName) && (current.customName ?? null) !== fields.customName;
}

function dietaryDiffers(current, fields) {
  return fields.dietaryPreference !== undefined && !sameDietary(current.dietaryPreference, fields.dietaryPreference);
}

/**
 * Shared fields (table, +1 name, and for website RSVPs the RSVP status and dietary) whose website
 * and Notion values differ for one linked host guest. A blank +1 name on either side is not a value.
 */
function sharedFieldDifferences(planned, current, plusOneSlot, siteOwned, site) {
  const differences = [];
  const notionTable = planned.tableName ?? null;
  const websiteTable = current.tableName ?? null;
  if (notionTable !== websiteTable) {
    differences.push({ field: "table", label: "Table", notion: notionTable ?? "None", website: websiteTable ?? "None" });
  }
  const notionName = planned.notionPlusOneName?.trim() || null;
  const websiteName = plusOneSlot?.customName?.trim() || null;
  if (notionName && websiteName && notionName !== websiteName) {
    differences.push({ field: "plusOneName", label: "+1 name", notion: notionName, website: websiteName });
  }
  if (siteOwned) {
    const websiteStatus = attendanceStatus(current);
    if (notionReply(planned.rsvpStatus) && planned.rsvpStatus !== websiteStatus) {
      differences.push({ field: "rsvp", label: "RSVP", notion: planned.rsvpStatus, website: websiteStatus });
    }
    if (!sameDietary(planned.notionDietary, current.dietaryPreference)) {
      differences.push({
        field: "dietary",
        label: "Dietary",
        notion: planned.notionDietary || "None",
        website: current.dietaryPreference || "None",
      });
    }
  }
  if (site) differences.push(...siteOwnedDifferences(planned, current, site));
  return differences;
}

const invitedLabel = (invited) => (invited ? "Invited" : "Not invited");

/**
 * After the cutover the website owns these fields, so a Notion edit to one is a conflict to review
 * rather than a silent pull: name, church and dinner invites, and (via the host's invite) category and order.
 * `site` is { group, plannedGroup }: the website's invite and Notion's row for this host guest.
 */
function siteOwnedDifferences(planned, current, { group, plannedGroup }) {
  const differences = [];
  if ((current.name ?? "").trim() !== planned.name) {
    differences.push({ field: "name", label: "Name", notion: planned.name, website: current.name });
  }
  for (const [field, label] of [
    ["churchInvited", "Church invite"],
    ["dinnerInvited", "Dinner invite"],
  ]) {
    if (Boolean(planned[field]) !== Boolean(current[field])) {
      differences.push({ field, label, notion: invitedLabel(planned[field]), website: invitedLabel(current[field]) });
    }
  }
  const notionCategory = plannedGroup.category ?? null;
  const websiteCategory = group.category ?? null;
  if (notionCategory !== websiteCategory) {
    differences.push({
      field: "category",
      label: "Category",
      notion: notionCategory ?? "None",
      website: websiteCategory ?? "None",
    });
  }
  // Notion's order is only a value when the row has a Sort number; positions are not compared.
  if (plannedGroup.notionSort != null && plannedGroup.notionSort !== Number(group.sortOrder ?? 0)) {
    differences.push({
      field: "sortOrder",
      label: "Order",
      notion: String(plannedGroup.notionSort),
      website: String(group.sortOrder ?? 0),
    });
  }
  return differences;
}

/**
 * A host guest is in conflict when the website changed it since the last sync (its write-back to
 * Notion is still pending), Notion's page was edited after the edit time we last saw, and a shared
 * field now differs. Notion only records edit time per row, and our own pushes save the time they
 * produce, so a push never looks like a Notion edit. With no stored time yet there is no conflict.
 */
function findConflict(planned, current, plusOneSlot, siteOwned, site) {
  // After the cutover (`site` given) the website is primary: a Notion edit that changes any field
  // the website owns is a conflict whether or not a write-back is pending, with the website pre-selected.
  if (!isLater(planned.notionEditedAt, current?.notionLastEditedAt)) return null;
  if (!site && !current.notionSyncPending) return null;
  const fields = sharedFieldDifferences(planned, current, plusOneSlot, siteOwned, site);
  if (!fields.length) return null;
  return {
    fields,
    notionEditedAt: planned.notionEditedAt,
    websiteEditedAt: current.updatedAt ?? null,
    // The newer edit wins by default; the website side falls back to Notion when it has no time.
    preferred: site || isLater(current.updatedAt, planned.notionEditedAt) ? "website" : "notion",
  };
}

function guestFields(planned) {
  return {
    name: planned.name,
    customName: planned.customName ?? null,
    isPlusOne: planned.isPlusOne,
    slotType: planned.slotType,
    notionPageId: planned.key,
    churchInvited: planned.churchInvited,
    dinnerInvited: planned.dinnerInvited,
    sortOrder: planned.sortOrder,
    tableName: planned.tableName ?? null,
    notionLastEditedAt: planned.isPlusOne ? null : (planned.notionEditedAt ?? null),
  };
}

function fieldsDiffer(current, fields) {
  return (
    current.name !== fields.name ||
    current.isPlusOne !== fields.isPlusOne ||
    current.slotType !== fields.slotType ||
    current.notionPageId !== fields.notionPageId ||
    current.churchInvited !== fields.churchInvited ||
    current.dinnerInvited !== fields.dinnerInvited ||
    current.sortOrder !== fields.sortOrder ||
    (current.tableName ?? null) !== fields.tableName ||
    customNameDiffers(current, fields) ||
    Boolean(fields.rsvp && rsvpDiffers(current, fields.rsvp)) ||
    dietaryDiffers(current, fields) ||
    (fields.notionSyncPending !== undefined && fields.notionSyncPending !== Boolean(current.notionSyncPending))
  );
}

/**
 * Compare the planned groups with what the website has.
 * `existing`: [{ id, groupName, notionGroupKey, invitedAt, hasRsvp, rsvpSource, guests: [{ id, name,
 *   customName, isPlusOne, slotType, notionPageId, churchInvited, dinnerInvited, churchAttending, dinnerAttending,
 *   notionRsvpStatus, sortOrder, tableName, notionSyncPending, dietaryPreference, notionLastEditedAt, updatedAt }] }]
 * `hasRsvp` means a website (guest form or admin) RSVP exists; `rsvpSource` is "site", "notion" or null.
 * A table edited on the website and not yet written to Notion (host row still pending) is kept,
 * so the pending retry after the sync pushes it instead of the pull undoing it.
 * RSVP replies recorded in Notion are pulled for groups without a website RSVP: they set each
 * guest's attendance, and once every main guest has replied the group gets a Notion-sourced RSVP.
 * Guests changed on both sides are listed in `conflicts`; `conflictChoices` ({ guestId: "notion" |
 * "website" }) picks the side to keep, defaulting to the newer edit. Keeping the website leaves the
 * guest pending so the write-back after the sync pushes it; keeping Notion copies Notion's values in.
 * `cutover` is true once the cutover sync has run. Before it (seed mode) group creates and updates
 * carry Notion's category and order. After it the website keeps every site-owned field: matched
 * groups and guests are never renamed, moved, re-slotted, re-invited or re-RSVPed from Notion, new
 * slots and Notion replies are not pulled, and no group is deleted: Notion deletions are ignored.
 */
export function diffNotionSync(plannedResult, existing, { conflictChoices = {}, cutover = false } = {}) {
  const { groups: planned, warnings, stats } = plannedResult;
  const diff = {
    groupCreates: [],
    groupUpdates: [],
    groupDeletes: [],
    guestInserts: [],
    guestUpdates: [],
    guestDeletes: [],
    rsvpCreates: [],
    rsvpDeletes: [],
    invitedUpdates: [],
    warnings: [...warnings],
    stats,
    flaggedCount: 0,
    // Host guest ids whose +1 has a website name that Notion's "Plus One Name" is missing.
    plusOneNameWritebacks: [],
    // Guests edited on both Notion and the website since the last sync.
    conflicts: [],
    // Host guests with no other update whose Notion edit time should be saved as seen.
    notionSeen: [],
    // planned group key → existing group id, or `new:<key>` for groups to create
    groupRefs: {},
    // false in seed mode (before the cutover): category and order come from Notion in this sync.
    cutover,
    // Invites that will have no category after this sync (empty Notion Category in seed mode, new Notion rows after it).
    uncategorisedCount: 0,
  };

  const claimedGroups = new Set();
  const claimedGuests = new Set();
  const guestByNotionKey = new Map();
  const groupOfGuest = new Map();
  const hostIdByPage = new Map();
  for (const group of existing) {
    for (const guest of group.guests) {
      groupOfGuest.set(guest.id, group);
      if (guest.notionPageId) guestByNotionKey.set(guest.notionPageId, guest);
    }
  }
  // Conflicts are found up front (by Notion key) so slots see their host's resolution.
  const conflictByPage = new Map();
  for (const plannedGroup of planned) {
    for (const plannedGuest of plannedGroup.guests) {
      if (plannedGuest.isPlusOne) continue;
      const current = guestByNotionKey.get(plannedGuest.key);
      if (!current) continue;
      const siteOwned = groupOfGuest.get(current.id)?.rsvpSource === "site";
      const site = cutover ? { group: groupOfGuest.get(current.id), plannedGroup } : null;
      const conflict = findConflict(
        plannedGuest,
        current,
        guestByNotionKey.get(`${plannedGuest.key}:plus_one:1`),
        siteOwned,
        site,
      );
      if (!conflict) continue;
      const requested = conflictChoices[current.id];
      const choice = requested === "notion" || requested === "website" ? requested : conflict.preferred;
      conflictByPage.set(plannedGuest.key, { ...conflict, choice });
      diff.conflicts.push({
        guestId: current.id,
        name: plannedGuest.name,
        groupName: plannedGroup.groupName,
        ...conflict,
        choice,
      });
    }
  }
  const conflictChoice = (notionKey) => conflictByPage.get(notionHostPageId(notionKey))?.choice ?? null;
  const notionWinsField = (notionKey, field) => {
    const conflict = conflictByPage.get(notionHostPageId(notionKey));
    return conflict?.choice === "notion" && conflict.fields.some((entry) => entry.field === field);
  };
  const tableEditPending = (notionKey) =>
    Boolean(guestByNotionKey.get(notionHostPageId(notionKey))?.notionSyncPending) && !notionWinsField(notionKey, "table");

  // Update keys an admin explicitly took from Notion in the conflict review: the only way in after the cutover.
  const notionChosenKeys = (plannedGuest, hostConflict) => {
    const keys = [];
    const key = plannedGuest.key;
    if (notionWinsField(key, "table")) keys.push("tableName");
    if (key.endsWith(":plus_one:1") && notionWinsField(key, "plusOneName")) keys.push("customName");
    if (!plannedGuest.isPlusOne && notionWinsField(key, "rsvp")) keys.push("rsvp");
    if (!plannedGuest.isPlusOne && notionWinsField(key, "dietary")) keys.push("dietaryPreference");
    if (!plannedGuest.isPlusOne && notionWinsField(key, "name")) keys.push("name");
    if (!plannedGuest.isPlusOne && notionWinsField(key, "churchInvited")) keys.push("churchInvited");
    if (!plannedGuest.isPlusOne && notionWinsField(key, "dinnerInvited")) keys.push("dinnerInvited");
    if (hostConflict) keys.push("notionSyncPending");
    return keys;
  };

  const findGroup = (plannedGroup) => {
    const free = existing.filter((group) => !claimedGroups.has(group.id));
    const byKey = free.find((group) => group.notionGroupKey === plannedGroup.key);
    if (byKey) return byKey;
    const unlinked = free.filter((group) => !group.notionGroupKey);
    const plannedName = normalizeName(plannedGroup.groupName);
    const byName = unlinked.find((group) => normalizeName(group.groupName) === plannedName);
    if (byName) return byName;

    const plannedNames = new Set(
      plannedGroup.guests.filter((guest) => !guest.isPlusOne).map((guest) => normalizeName(guest.name)),
    );
    let best = null;
    let bestOverlap = 0;
    for (const group of unlinked) {
      const overlap = group.guests.filter(
        (guest) => !guest.isPlusOne && plannedNames.has(normalizeName(guest.name)),
      ).length;
      if (overlap > bestOverlap) {
        best = group;
        bestOverlap = overlap;
      }
    }
    return best;
  };

  for (const plannedGroup of planned) {
    const match = findGroup(plannedGroup);
    let groupRef;
    if (match) {
      claimedGroups.add(match.id);
      groupRef = match.id;
      const changes = [];
      // After the cutover the website owns the name; before it Notion's name wins.
      const groupName = cutover ? match.groupName : plannedGroup.groupName;
      if (match.groupName !== groupName) {
        changes.push(`name "${match.groupName}" → "${groupName}"`);
      }
      // After the cutover only a category or order the admin took from Notion in the review is written.
      const hostKey = plannedGroup.guests.find((guest) => !guest.isPlusOne)?.key;
      const takeCategory = cutover && hostKey && notionWinsField(hostKey, "category");
      const takeOrder = cutover && hostKey && notionWinsField(hostKey, "sortOrder");
      const seed = cutover
        ? {
            ...(takeCategory ? { category: plannedGroup.category } : {}),
            ...(takeOrder ? { sortOrder: plannedGroup.notionSort } : {}),
          }
        : { category: plannedGroup.category, sortOrder: plannedGroup.sortOrder };
      if ((!cutover || takeCategory) && (match.category ?? null) !== plannedGroup.category) {
        changes.push(`category "${match.category ?? "none"}" → "${plannedGroup.category ?? "none"}"`);
      }
      const nextOrder = cutover ? plannedGroup.notionSort : plannedGroup.sortOrder;
      if ((!cutover || takeOrder) && (match.sortOrder ?? 0) !== nextOrder) {
        changes.push(`order ${match.sortOrder ?? 0} → ${nextOrder}`);
      }
      if (changes.length || match.notionGroupKey !== plannedGroup.key) {
        diff.groupUpdates.push({
          id: match.id,
          groupName,
          notionGroupKey: plannedGroup.key,
          ...seed,
          changes: changes.length ? changes : ["linked to Notion"],
        });
      }
    } else {
      groupRef = `new:${plannedGroup.key}`;
      diff.groupCreates.push({
        ref: groupRef,
        groupName: plannedGroup.groupName,
        notionGroupKey: plannedGroup.key,
        ...(cutover ? {} : { category: plannedGroup.category, sortOrder: plannedGroup.sortOrder }),
      });
    }
    diff.groupRefs[plannedGroup.key] = groupRef;

    // A website RSVP (guest form or admin edit) always wins over Notion.
    const siteOwned = match?.rsvpSource === "site";
    // After the cutover the website owns everything about an existing invite.
    const siteKeeps = cutover && Boolean(match);
    const localGuests = match ? match.guests.filter((guest) => !guest.notionPageId) : [];
    const freeLocal = (predicate) =>
      localGuests
        .filter((guest) => !claimedGuests.has(guest.id) && predicate(guest))
        .sort((a, b) => a.sortOrder - b.sortOrder)[0];

    for (const plannedGuest of plannedGroup.guests) {
      let fields = guestFields(plannedGuest);
      let current = guestByNotionKey.get(plannedGuest.key);
      if (current && claimedGuests.has(current.id)) current = undefined;
      if (!current && match) {
        current = plannedGuest.isPlusOne
          ? freeLocal((guest) => guest.isPlusOne)
          : freeLocal((guest) => !guest.isPlusOne && normalizeName(guest.name) === normalizeName(plannedGuest.name));
      }

      const hostConflict = plannedGuest.isPlusOne ? null : conflictByPage.get(plannedGuest.key);
      const keepNotionRsvp = !plannedGuest.isPlusOne && notionWinsField(plannedGuest.key, "rsvp");
      fields.rsvp = siteOwned && !keepNotionRsvp ? null : notionRsvpFields(plannedGuest, current);
      if (hostConflict?.choice === "notion") {
        // The fields the admin chose are now the same on both sides. The guest stays pending only if the
        // website still owes Notion a status: its RSVP, or "Invited" when there is no website RSVP.
        // The write-back after the sync then sends it, and finds the chosen fields already matching.
        fields.notionSyncPending = siteOwned
          ? !keepNotionRsvp && attendanceStatus(current) !== plannedGuest.rsvpStatus
          : Boolean(match?.invitedAt) && needsInvitedStatus(plannedGuest.rsvpStatus);
        if (notionWinsField(plannedGuest.key, "dietary")) fields.dietaryPreference = plannedGuest.notionDietary;
      }
      // Keeping the website's side leaves the guest pending, so the push after the sync writes the
      // website's values back over Notion's edit.
      if (hostConflict?.choice === "website") fields.notionSyncPending = true;
      // Keeping the website's +1 name: don't pull Notion's; the write-back after the sync pushes it.
      if (plannedGuest.key.endsWith(":plus_one:1") && conflictChoice(plannedGuest.key) === "website") {
        fields.customName = null;
      }

      if (!current) {
        // Slots are site-owned after the cutover, so a new Notion slot is not added to an existing invite.
        if (!siteKeeps) diff.guestInserts.push({ groupRef, groupName: plannedGroup.groupName, ...fields });
        continue;
      }

      claimedGuests.add(current.id);
      if (!plannedGuest.isPlusOne) hostIdByPage.set(plannedGuest.key, current.id);
      if (siteKeeps) {
        if (groupOfGuest.get(current.id).id !== groupRef) continue;
        fields = keepSiteFields("guest", fields, current, notionChosenKeys(plannedGuest, hostConflict));
      }
      if (plannedGuest.key.endsWith(":plus_one:1") && !plannedGuest.customName && current.customName?.trim()) {
        const hostId = hostIdByPage.get(notionHostPageId(plannedGuest.key));
        if (hostId) diff.plusOneNameWritebacks.push(hostId);
      }
      if (tableEditPending(plannedGuest.key)) fields.tableName = current.tableName ?? null;
      const sourceGroup = groupOfGuest.get(current.id);
      const moved = sourceGroup.id !== groupRef;
      const changes = describeGuestChanges(current, fields);
      if (moved) changes.unshift(`moved from "${sourceGroup.groupName}"`);
      if (hostConflict?.choice === "notion") {
        changes.push(`kept Notion's ${hostConflict.fields.map((entry) => entry.label).join(", ")}`);
      }
      const changed = moved || fieldsDiffer(current, fields);
      // Postgres and Notion format timestamps differently, so compare instants, not strings.
      const seenChanged =
        fields.notionLastEditedAt &&
        (!current.notionLastEditedAt || Date.parse(fields.notionLastEditedAt) !== Date.parse(current.notionLastEditedAt));
      if (!changed && seenChanged) {
        diff.notionSeen.push({ id: current.id, notionLastEditedAt: fields.notionLastEditedAt });
      }
      if (changed) {
        const flagged = moved && sourceGroup.hasRsvp;
        diff.guestUpdates.push({
          id: current.id,
          groupRef,
          groupName: plannedGroup.groupName,
          movedFrom: moved ? sourceGroup.groupName : null,
          fields,
          changes: changes.length ? changes : ["linked to Notion"],
          flagged,
        });
        if (flagged) diff.flaggedCount += 1;
      }
    }

    const mainGuests = plannedGroup.guests.filter((guest) => !guest.isPlusOne);
    const allReplied =
      !siteOwned && !siteKeeps && mainGuests.length > 0 && mainGuests.every((guest) => notionReply(guest.rsvpStatus));
    if (allReplied && match?.rsvpSource !== "notion") {
      diff.rsvpCreates.push({ groupRef, groupName: plannedGroup.groupName, responderName: mainGuests[0].name });
    } else if (!allReplied && !siteKeeps && match?.rsvpSource === "notion") {
      diff.rsvpDeletes.push({ groupId: match.id, groupName: plannedGroup.groupName });
    }
    if (!siteKeeps && !match?.invitedAt && plannedGroup.guests.some((guest) => notionMarksInvited(guest.rsvpStatus))) {
      diff.invitedUpdates.push({ groupRef, groupName: plannedGroup.groupName });
    }
  }

  for (const group of existing) {
    if (!claimedGroups.has(group.id)) {
      // After the cutover the website owns the guest list: a group with no Notion row is either
      // website-created or a Notion deletion, and neither removes anything here (#91 archives
      // Notion pages when the site deletes; #93 may surface missing Notion rows in the review).
      if (cutover) continue;
      const remaining = group.guests.filter((guest) => !claimedGuests.has(guest.id));
      diff.groupDeletes.push({
        id: group.id,
        groupName: group.groupName,
        guestCount: remaining.length,
        flagged: group.hasRsvp,
      });
      if (group.hasRsvp) diff.flaggedCount += 1;
      continue;
    }
    if (cutover) continue;
    for (const guest of group.guests) {
      if (claimedGuests.has(guest.id)) continue;
      diff.guestDeletes.push({
        id: guest.id,
        groupId: group.id,
        name: guest.name,
        groupName: group.groupName,
        flagged: group.hasRsvp,
      });
      if (group.hasRsvp) diff.flaggedCount += 1;
    }
  }

  diff.uncategorisedCount = cutover
    ? diff.groupCreates.length
    : planned.filter((group) => group.category === null).length;

  return diff;
}

/**
 * Admin edits never change the guest list: names, slot types, church/dinner invites and order
 * come from Notion, so each stored guest keeps those and only takes the website-owned fields.
 * Guests missing from `edits` stay as stored; edits for unknown guests are ignored.
 * `edits` are cleaned camelCase guests from the edit endpoint.
 */
export function applyGuestEdits(dbGuests, edits) {
  const editsById = new Map(edits.filter((guest) => guest.id).map((guest) => [guest.id, guest]));
  return [...dbGuests]
    .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
    .map((dbGuest) => {
      const stored = mapInviteGuest(dbGuest);
      const edit = editsById.get(stored.id) ?? stored;
      return {
        ...edit,
        id: stored.id,
        sortOrder: stored.sortOrder,
        name: stored.name,
        isPlusOne: stored.isPlusOne,
        slotType: stored.slotType,
        churchInvited: stored.churchInvited,
        dinnerInvited: stored.dinnerInvited,
        churchAttending: Boolean(stored.churchInvited && edit.churchAttending),
        dinnerAttending: Boolean(stored.dinnerInvited && edit.dinnerAttending),
      };
    });
}
