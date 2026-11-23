import { applyNotionLocks } from "../_lib/notionSync.js";
import { pushToNotionSafely } from "../_lib/notionPush.js";
import { jsonMethod, requireAdmin } from "../_lib/session.js";
import {
  buildGroupNormalizedName,
  getServiceClient,
  mapInviteGroup,
  normalizeDinnerMealOption,
} from "../_lib/supabase.js";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanGuest(guest) {
  return {
    id: typeof guest.id === "string" && uuidRegex.test(guest.id) ? guest.id : null,
    name: String(guest.name ?? "").trim() || (guest.isPlusOne ? "Plus One" : ""),
    isPlusOne: Boolean(guest.isPlusOne),
    customName: guest.isPlusOne && guest.customName ? String(guest.customName).trim() : null,
    churchInvited: Boolean(guest.churchInvited),
    dinnerInvited: Boolean(guest.dinnerInvited),
    churchAttending: Boolean(guest.churchInvited && guest.churchAttending),
    dinnerAttending: Boolean(guest.dinnerInvited && guest.dinnerAttending),
    dinnerMeal: normalizeDinnerMealOption(guest.dinnerMeal),
    dietaryPreference: String(guest.dietaryPreference ?? "").trim(),
    remarks: String(guest.remarks ?? "").trim(),
    churchCheckedIn: Boolean(guest.churchCheckedIn),
    dinnerCheckedIn: Boolean(guest.dinnerCheckedIn),
  };
}

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["DELETE", "PUT"])) return;
  if (!requireAdmin(req, res)) return;

  try {
    const supabase = getServiceClient();

    const { data: currentGroup, error: currentGroupError } = await supabase
      .from("invite_groups")
      .select("group_name,notion_group_key")
      .eq("id", req.query.id)
      .maybeSingle();
    if (currentGroupError) throw currentGroupError;

    if (req.method === "DELETE") {
      if (currentGroup?.notion_group_key) {
        res.status(409).json({ error: "This invite is managed in Notion. Remove it there, then sync." });
        return;
      }
      const { error } = await supabase.from("invite_groups").delete().eq("id", req.query.id);
      if (error) throw error;
      res.status(200).json({ ok: true });
      return;
    }

    const input = req.body || {};
    const invitePassword = String(input.invitePassword || input.invite_password || "").trim();
    const rawGuests = Array.isArray(input.guests) ? input.guests : [];

    const { data: currentGuests, error: currentGuestsError } = await supabase
      .from("invite_guests")
      .select("*")
      .eq("invite_group_id", req.query.id);
    if (currentGuestsError) throw currentGuestsError;

    const locked = applyNotionLocks(currentGroup, currentGuests ?? [], {
      groupName: String(input.groupName || "").trim(),
      guests: rawGuests.map(cleanGuest).filter((guest) => guest.name),
    });
    const groupName = locked.groupName;
    const cleanedGuests = locked.guests.map((guest, index) => ({ ...guest, sortOrder: index }));

    if (!groupName) {
      res.status(400).json({ error: "Invite group name is required." });
      return;
    }
    if (!invitePassword) {
      res.status(400).json({ error: "Invite password is required." });
      return;
    }

    if (!cleanedGuests.length) {
      res.status(400).json({ error: "Please keep at least one guest." });
      return;
    }

    const now = new Date().toISOString();
    const { data: groupData, error: groupError } = await supabase
      .from("invite_groups")
      .update({
        group_name: groupName,
        invite_password: invitePassword,
        normalized_name: buildGroupNormalizedName(groupName, cleanedGuests),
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

    // Delete removed rows and upsert kept/new rows
    const keptIds = new Set(cleanedGuests.map((guest) => guest.id).filter(Boolean));
    const removedIds = (currentGuests ?? [])
      .map((row) => row.id)
      .filter((id) => !keptIds.has(id));

    if (removedIds.length) {
      const { error: deleteError } = await supabase
        .from("invite_guests")
        .delete()
        .in("id", removedIds);
      if (deleteError) throw deleteError;
    }

    const existingRowsToUpsert = cleanedGuests.filter((guest) => guest.id);
    if (existingRowsToUpsert.length) {
      const { error: upsertError } = await supabase.from("invite_guests").upsert(
        existingRowsToUpsert.map((guest) => ({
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

    const newRowsToInsert = cleanedGuests.filter((guest) => !guest.id);
    if (newRowsToInsert.length) {
      const { error: insertError } = await supabase.from("invite_guests").insert(
        newRowsToInsert.map((guest) => ({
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
      );
      if (insertError) throw insertError;
    }

    // Changing attendance on an RSVP pulled from Notion makes it a website RSVP, so the next
    // sync keeps the admin's answer instead of re-applying Notion's.
    const currentById = new Map((currentGuests ?? []).map((row) => [row.id, row]));
    const attendanceChanged = cleanedGuests.some((guest) => {
      const current = guest.id ? currentById.get(guest.id) : null;
      return (
        !current ||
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

    const { data: finalGuests, error: finalGuestsError } = await supabase
      .from("invite_guests")
      .select("*")
      .eq("invite_group_id", req.query.id)
      .order("sort_order", { ascending: true });
    if (finalGuestsError) throw finalGuestsError;

    // Admin RSVP edits (attendance, dietary) flow back to Notion; failures stay pending for the next Sync.
    await pushToNotionSafely(supabase, { groupIds: [req.query.id], includePlusOneName: true });

    res.status(200).json({ invite: mapInviteGroup(groupData, finalGuests ?? []) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Unable to update invite." });
  }
}
