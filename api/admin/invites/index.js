import { jsonMethod, requireAdmin } from "../_lib/session.js";
import {
  buildGroupNormalizedName,
  createUniqueInvitePassword,
  getServiceClient,
  listAdminInviteRows,
  mapInviteGroup,
  normalizeDinnerMealOption,
} from "../_lib/supabase.js";

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET", "POST"])) return;
  if (!requireAdmin(req, res)) return;

  try {
    if (req.method === "GET") {
      res.status(200).json({ rows: await listAdminInviteRows() });
      return;
    }

    const input = req.body || {};
    const groupName = String(input.groupName || "").trim();
    if (!groupName) {
      res.status(400).json({ error: "Invite group name is required." });
      return;
    }

    const rawGuests = Array.isArray(input.guests) ? input.guests : [];
    const cleanedGuests = rawGuests
      .map((guest, index) => ({
        sortOrder: index,
        name: String(guest.name ?? "").trim() || (guest.isPlusOne ? "Plus One" : ""),
        isPlusOne: Boolean(guest.isPlusOne),
        customName: guest.customName ? String(guest.customName).trim() : null,
        churchInvited: Boolean(guest.churchInvited ?? true),
        dinnerInvited: Boolean(guest.dinnerInvited ?? false),
        dinnerMeal: normalizeDinnerMealOption(guest.dinnerMeal),
        dietaryPreference: String(guest.dietaryPreference ?? "").trim(),
        remarks: String(guest.remarks ?? "").trim(),
      }))
      .filter((guest) => guest.name);

    if (!cleanedGuests.length) {
      res.status(400).json({ error: "Please add at least one guest." });
      return;
    }

    const supabase = getServiceClient();
    const invitePassword = await createUniqueInvitePassword(supabase, input.invitePassword || input.invite_password);

    const { data: groupData, error: groupError } = await supabase
      .from("invite_groups")
      .insert({
        group_name: groupName,
        invite_password: invitePassword,
        normalized_name: buildGroupNormalizedName(groupName, cleanedGuests),
        notes: input.notes ? String(input.notes).trim() : null,
      })
      .select("*")
      .single();

    if (groupError) {
      if (groupError.code === "23505") {
        res.status(409).json({ error: "Invite password must be unique." });
        return;
      }
      throw groupError;
    }

    const { data: guestRows, error: guestsError } = await supabase
      .from("invite_guests")
      .insert(
        cleanedGuests.map((guest) => ({
          invite_group_id: groupData.id,
          sort_order: guest.sortOrder,
          name: guest.name,
          is_plus_one: guest.isPlusOne,
          custom_name: guest.customName,
          church_invited: guest.churchInvited,
          dinner_invited: guest.dinnerInvited,
          dinner_meal: guest.dinnerMeal,
          dietary_preference: guest.dietaryPreference,
          remarks: guest.remarks,
        })),
      )
      .select("*")
      .order("sort_order", { ascending: true });

    if (guestsError) throw guestsError;

    res.status(200).json({ invite: mapInviteGroup(groupData, guestRows ?? []) });
  } catch (error) {
    console.error("Unable to save invite.", error);
    res.status(500).json({ error: "Unable to save invite." });
  }
}
