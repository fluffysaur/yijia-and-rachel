import { normalizeInvitePassword } from "../_lib/invitePassword.js";
import { applyGuestEdits } from "../_lib/notionSync.js";
import { cleanCategory } from "../_lib/inviteOrder.js";
import { markInvitesPending, moveInvite } from "../_lib/inviteWrites.js";
import { archiveGroupPages } from "../_lib/notionPush.js";
import { selectAll } from "../_lib/paged.js";
import { jsonMethod, requireAdmin } from "../_lib/session.js";
import {
  buildGroupNormalizedName,
  getServiceClient,
  mapInviteGroup,
  normalizeDinnerMealOption,
} from "../_lib/supabase.js";

function cleanGuest(guest) {
  return {
    id: String(guest.id ?? ""),
    customName: guest.customName ? String(guest.customName).trim() || null : null,
    churchAttending: Boolean(guest.churchAttending),
    dinnerAttending: Boolean(guest.dinnerAttending),
    dinnerMeal: normalizeDinnerMealOption(guest.dinnerMeal),
    dietaryPreference: String(guest.dietaryPreference ?? "").trim(),
    remarks: String(guest.remarks ?? "").trim(),
    churchCheckedIn: Boolean(guest.churchCheckedIn),
    dinnerCheckedIn: Boolean(guest.dinnerCheckedIn),
    // Optional: who is invited to which event (the guest list editor, issue #92).
    churchInvited: typeof guest.churchInvited === "boolean" ? guest.churchInvited : undefined,
    dinnerInvited: typeof guest.dinnerInvited === "boolean" ? guest.dinnerInvited : undefined,
  };
}

const addableSlots = new Set(["plus_one", "child"]);

const clearedSuggestion = { suggested_name: null, suggested_name_at: null };

async function readSavedInvite(supabase, id) {
  const { data: finalGuests, error: finalGuestsError } = await supabase
    .from("invite_guests")
    .select("*")
    .eq("invite_group_id", id)
    .order("sort_order", { ascending: true });
  if (finalGuestsError) throw finalGuestsError;
  const { data: savedGroup, error: savedGroupError } = await supabase
    .from("invite_groups")
    .select("*")
    .eq("id", id)
    .single();
  if (savedGroupError) throw savedGroupError;
  return mapInviteGroup(savedGroup, finalGuests ?? []);
}

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["PUT", "DELETE"])) return;
  if (!requireAdmin(req, res)) return;

  try {
    const supabase = getServiceClient();

    // DELETE archives the invite's Notion page straight away, not on the next "Update Notion": once the
    // invite is gone nothing could be flagged, and a Sync would add it back. If that fails it is kept.
    if (req.method === "DELETE") {
      const archived = await archiveGroupPages(supabase, [req.query.id]);
      if (archived && archived.failed > 0) {
        res.status(502).json({ error: "Couldn't archive the Notion page, so the invite was kept. Try again." });
        return;
      }
      const { error: deleteError } = await supabase.from("invite_groups").delete().eq("id", req.query.id);
      if (deleteError) throw deleteError;
      res.status(200).json({ removed: true });
      return;
    }

    const { data: currentGroup, error: currentGroupError } = await supabase
      .from("invite_groups")
      .select("group_name,category")
      .eq("id", req.query.id)
      .maybeSingle();
    if (currentGroupError) throw currentGroupError;

    if (!currentGroup) {
      res.status(404).json({ error: "Invite not found." });
      return;
    }

    const input = req.body || {};

    // Dismissing a guest's name fix only clears the suggestion: nothing about the invite changed, so
    // it is not flagged for Notion. It never touches the column unless there is something to clear.
    if (Array.isArray(input.dismissNameFixGuestIds)) {
      const dismissIds = input.dismissNameFixGuestIds.map(String);
      if (dismissIds.length) {
        const { error: dismissError } = await supabase
          .from("invite_guests")
          .update(clearedSuggestion)
          .eq("invite_group_id", req.query.id)
          .in("id", dismissIds);
        if (dismissError) throw dismissError;
      }
      const invite = await readSavedInvite(supabase, req.query.id);
      res.status(200).json({ invite, notionPending: invite.notionSyncPending });
      return;
    }

    const invitePassword = String(input.invitePassword || input.invite_password || "").trim();
    const rawGuests = Array.isArray(input.guests) ? input.guests : [];

    const { data: allGuests, error: currentGuestsError } = await supabase
      .from("invite_guests")
      .select("*")
      .eq("invite_group_id", req.query.id);
    if (currentGuestsError) throw currentGuestsError;

    // Only this invite's +1 and child slots can be removed, never a main guest.
    const isSlotRow = (guest) => Boolean(guest.is_plus_one) || (guest.slot_type ?? "guest") !== "guest";
    const removeIds = new Set(
      (Array.isArray(input.removeGuestIds) ? input.removeGuestIds : []).map(String),
    );
    const removedGuests = (allGuests ?? []).filter((guest) => removeIds.has(String(guest.id)) && isSlotRow(guest));
    const removedIds = new Set(removedGuests.map((guest) => guest.id));
    const currentGuests = (allGuests ?? []).filter((guest) => !removedIds.has(guest.id));

    const newName = typeof input.groupName === "string" ? input.groupName.trim() : "";
    let groupName = newName || currentGroup.group_name;
    const hasCategory = Object.hasOwn(input, "category");
    const category = hasCategory ? cleanCategory(input.category) : (currentGroup.category ?? null);
    const reorder = (hasCategory && category !== (currentGroup.category ?? null)) || Number.isInteger(input.position);
    const cleanedEdits = rawGuests.map(cleanGuest);
    const invitedById = new Map(cleanedEdits.map((guest) => [guest.id, guest]));
    const cleanedGuests = applyGuestEdits(currentGuests ?? [], cleanedEdits).map((guest) => {
      const edit = invitedById.get(guest.id);
      const churchInvited = edit?.churchInvited ?? guest.churchInvited;
      const dinnerInvited = edit?.dinnerInvited ?? guest.dinnerInvited;
      return {
        ...guest,
        customName: guest.isPlusOne ? guest.customName : null,
        churchInvited,
        dinnerInvited,
        churchAttending: Boolean(churchInvited && guest.churchAttending),
        dinnerAttending: Boolean(dinnerInvited && guest.dinnerAttending),
      };
    });

    // Accepting a guest's name fix (the admin may edit it first) renames that main guest like any admin
    // edit, so it is flagged for Notion below. A one-person invite keeps its name in step with its host.
    const acceptedFixes = (Array.isArray(input.acceptNameFixes) ? input.acceptNameFixes : [])
      .map((fix) => ({ guestId: String(fix?.guestId ?? ""), name: String(fix?.name ?? "").trim().replace(/\s+/g, " ") }))
      .filter((fix) => fix.guestId && fix.name);
    const acceptedIds = [];
    let acceptedGroupName = null;
    for (const fix of acceptedFixes) {
      const target = cleanedGuests.find((guest) => guest.id === fix.guestId && !guest.isPlusOne && (guest.slotType ?? "guest") === "guest");
      if (!target) continue;
      if (target.name === currentGroup.group_name) acceptedGroupName = fix.name;
      target.name = fix.name;
      acceptedIds.push(target.id);
    }

    const normalizedPassword = normalizeInvitePassword(invitePassword);
    if (!invitePassword || !normalizedPassword) {
      res.status(400).json({ error: "Invite password is required." });
      return;
    }

    const existingGroups = await selectAll(supabase, "invite_groups", "id,invite_password");
    const duplicate = existingGroups.find(
      (group) =>
        String(group.id) !== String(req.query.id) &&
        normalizeInvitePassword(group.invite_password) === normalizedPassword,
    );
    if (duplicate) {
      res.status(409).json({ error: "Invite password must be unique." });
      return;
    }

    // Renaming a one-person invite renames its main guest too (both show as Guest Name in Notion).
    if (newName && newName !== currentGroup.group_name) {
      const host = cleanedGuests.find((guest) => !guest.isPlusOne && guest.name === currentGroup.group_name);
      if (host) host.name = newName;
    }

    if (acceptedGroupName && !newName) groupName = acceptedGroupName;

    const now = new Date().toISOString();
    // New +1 or child slots from the editor go last on the invite; Notion gets them in the next update.
    const newSlots = (Array.isArray(input.addGuests) ? input.addGuests : [])
      .filter((slot) => addableSlots.has(slot?.slotType))
      .map((slot, index) => ({
        invite_group_id: req.query.id,
        name: slot.slotType === "child" ? "Child" : "Plus One",
        sort_order: Math.max(-1, ...cleanedGuests.map((guest) => Number(guest.sortOrder ?? 0))) + 1 + index,
        is_plus_one: true,
        slot_type: slot.slotType,
        custom_name: slot.customName ? String(slot.customName).trim() || null : null,
        church_invited: Boolean(slot.churchInvited),
        dinner_invited: Boolean(slot.dinnerInvited),
        church_attending: false,
        dinner_attending: false,
        dinner_meal: normalizeDinnerMealOption(undefined),
        dietary_preference: "",
        remarks: "",
        notion_sync_pending: true,
      }));
    const { data: groupData, error: groupError } = await supabase
      .from("invite_groups")
      .update({
        invite_password: invitePassword,
        group_name: groupName,
        normalized_name: buildGroupNormalizedName(groupName, cleanedGuests),
        ...(hasCategory ? { category } : {}),
        notes: input.notes ? String(input.notes).trim() : null,
        updated_at: now,
      })
      .eq("id", req.query.id)
      .select("*")
      .single();

    if (groupError) {
      if (groupError.code === "23505") {
        res.status(409).json({ error: "Invite password must be unique." });
        return;
      }
      throw groupError;
    }

    if (cleanedGuests.length) {
      const { error: upsertError } = await supabase.from("invite_guests").upsert(
        cleanedGuests.map((guest) => ({
          id: guest.id,
          invite_group_id: req.query.id,
          sort_order: guest.sortOrder,
          name: guest.name,
          is_plus_one: guest.isPlusOne,
          custom_name: guest.customName,
          church_invited: guest.churchInvited,
          dinner_invited: guest.dinnerInvited,
          church_attending: guest.churchAttending,
          dinner_attending: guest.dinnerAttending,
          dinner_meal: guest.dinnerMeal,
          dietary_preference: guest.dietaryPreference,
          remarks: guest.remarks,
          church_checked_in: guest.churchCheckedIn,
          dinner_checked_in: guest.dinnerCheckedIn,
          updated_at: now,
        })),
        { onConflict: "id" },
      );
      if (upsertError) throw upsertError;
    }

    // Inviting someone by hand settles what they asked for through a general link. Nothing is written
    // unless there is a request, so the request columns need not exist.
    for (const event of ["church", "dinner"]) {
      const askedIds = new Set(currentGuests.filter((guest) => guest[`${event}_request`]).map((guest) => guest.id));
      const settledIds = cleanedGuests.filter((guest) => askedIds.has(guest.id) && guest[`${event}Invited`]).map((guest) => guest.id);
      if (settledIds.length) {
        const { error: settleError } = await supabase
          .from("invite_guests")
          .update({ [`${event}_request`]: null })
          .eq("invite_group_id", req.query.id)
          .in("id", settledIds);
        if (settleError) throw settleError;
      }
    }

    if (acceptedIds.length) {
      const { error: clearError } = await supabase
        .from("invite_guests")
        .update(clearedSuggestion)
        .eq("invite_group_id", req.query.id)
        .in("id", acceptedIds);
      if (clearError) throw clearError;
    }

    if (removedGuests.length) {
      // Slots have no Notion page of their own; the next Notion update renumbers the host's slot keys and
      // lowers its +1 / kids counts.
      const { error: removeError } = await supabase
        .from("invite_guests")
        .delete()
        .eq("invite_group_id", req.query.id)
        .in("id", [...removedIds]);
      if (removeError) throw removeError;
    }

    if (newSlots.length) {
      const { error: slotsError } = await supabase.from("invite_guests").insert(newSlots);
      if (slotsError) throw slotsError;
    }

    // Changing attendance on an RSVP pulled from Notion makes it a website RSVP, so the next
    // sync keeps the admin's answer instead of re-applying Notion's.
    const currentById = new Map((currentGuests ?? []).map((row) => [row.id, row]));
    const attendanceChanged = cleanedGuests.some((guest) => {
      const current = currentById.get(guest.id);
      return (
        Boolean(current.church_attending) !== Boolean(guest.churchAttending) ||
        Boolean(current.dinner_attending) !== Boolean(guest.dinnerAttending)
      );
    });
    if (attendanceChanged) {
      const { error: sourceError } = await supabase
        .from("rsvp_responses")
        .update({ source: "site", updated_at: now })
        .eq("invite_group_id", req.query.id)
        .eq("source", "notion");
      if (sourceError) throw sourceError;
    }

    // Moving to a category or position renumbers only that category.
    const movedIds = reorder ? await moveInvite(supabase, req.query.id, category, input.position) : [];

    const { notionPending } = await markInvitesPending(supabase, req.query.id, movedIds);

    const invite = await readSavedInvite(supabase, req.query.id);

    res.status(200).json({ invite, notionPending });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Unable to update invite." });
  }
}
