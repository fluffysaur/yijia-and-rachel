import { normalizeInvitePassword } from "../_lib/invitePassword.js";
import { applyGuestEdits } from "../_lib/notionSync.js";
import { pushToNotionSafely } from "../_lib/notionPush.js";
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
  };
}

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["PUT"])) return;
  if (!requireAdmin(req, res)) return;

  try {
    const supabase = getServiceClient();

    const { data: currentGroup, error: currentGroupError } = await supabase
      .from("invite_groups")
      .select("group_name")
      .eq("id", req.query.id)
      .maybeSingle();
    if (currentGroupError) throw currentGroupError;

    if (!currentGroup) {
      res.status(404).json({ error: "Invite not found." });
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

    const groupName = currentGroup.group_name;
    const cleanedGuests = applyGuestEdits(currentGuests ?? [], rawGuests.map(cleanGuest)).map((guest) => ({
      ...guest,
      customName: guest.isPlusOne ? guest.customName : null,
    }));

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

    const now = new Date().toISOString();
    const { data: groupData, error: groupError } = await supabase
      .from("invite_groups")
      .update({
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
