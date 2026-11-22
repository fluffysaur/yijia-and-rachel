import { jsonMethod, requireAdmin } from "../_lib/session.js";
import {
  buildGroupNormalizedName,
  getServiceClient,
  mapInviteGroup,
  normalizeDinnerMealOption,
} from "../_lib/supabase.js";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["DELETE", "PUT"])) return;
  if (!requireAdmin(req, res)) return;

  try {
    const supabase = getServiceClient();

    if (req.method === "DELETE") {
      const { error } = await supabase.from("invite_groups").delete().eq("id", req.query.id);
      if (error) throw error;
      res.status(200).json({ ok: true });
      return;
    }

    const input = req.body || {};
    const groupName = String(input.groupName || "").trim();
    const invitePassword = String(input.invitePassword || input.invite_password || "").trim();
    const rawGuests = Array.isArray(input.guests) ? input.guests : [];

    if (!groupName) {
      res.status(400).json({ error: "Invite group name is required." });
      return;
    }
    if (!invitePassword) {
      res.status(400).json({ error: "Invite password is required." });
      return;
    }

    const cleanedGuests = rawGuests
      .map((guest, index) => ({
        id: typeof guest.id === "string" && uuidRegex.test(guest.id) ? guest.id : null,
        sortOrder: index,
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
      }))
      .filter((guest) => guest.name);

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

    // Fetch existing guest IDs so we can delete removed rows and upsert kept/new rows
    const { data: existingGuests, error: existingError } = await supabase
      .from("invite_guests")
      .select("id")
      .eq("invite_group_id", req.query.id);
    if (existingError) throw existingError;

    const keptIds = new Set(cleanedGuests.map((guest) => guest.id).filter(Boolean));
    const removedIds = (existingGuests ?? [])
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

    const { data: finalGuests, error: finalGuestsError } = await supabase
      .from("invite_guests")
      .select("*")
      .eq("invite_group_id", req.query.id)
      .order("sort_order", { ascending: true });
    if (finalGuestsError) throw finalGuestsError;

    res.status(200).json({ invite: mapInviteGroup(groupData, finalGuests ?? []) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Unable to update invite." });
  }
}
