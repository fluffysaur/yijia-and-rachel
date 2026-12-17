import { cleanCategory } from "../_lib/inviteOrder.js";
import { moveInvite, pushInvites } from "../_lib/inviteWrites.js";
import { jsonMethod, requireAdmin } from "../_lib/session.js";
import {
  buildGroupNormalizedName,
  createUniqueInvitePasswords,
  getServiceClient,
  listAdminInviteRows,
  mapInviteGroup,
  normalizeDinnerMealOption,
} from "../_lib/supabase.js";

const slotTypes = new Set(["guest", "plus_one", "child"]);

function cleanNewGuest(guest, index) {
  const slotType = slotTypes.has(guest?.slotType) ? guest.slotType : "guest";
  const isSlot = slotType !== "guest";
  return {
    name: String(guest?.name ?? "").trim() || (slotType === "plus_one" ? "Plus One" : slotType === "child" ? "Child" : ""),
    sort_order: index,
    is_plus_one: isSlot,
    slot_type: slotType,
    custom_name: isSlot && guest?.customName ? String(guest.customName).trim() || null : null,
    // A new invite is church only unless the admin chose otherwise.
    church_invited: typeof guest?.churchInvited === "boolean" ? guest.churchInvited : true,
    dinner_invited: typeof guest?.dinnerInvited === "boolean" ? guest.dinnerInvited : false,
    church_attending: false,
    dinner_attending: false,
    dinner_meal: normalizeDinnerMealOption(undefined),
    dietary_preference: "",
    remarks: "",
    // Flagged until Notion has the invite, so a failed push stays visible and retryable.
    notion_sync_pending: index === 0,
  };
}

// Invites are created here (the website owns the guest list, issue #91) or by the one-time Notion
// seed (api/admin/notion-sync.js). Each save is pushed to Notion in the background.
export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET", "POST"])) return;
  if (!requireAdmin(req, res)) return;

  if (req.method === "POST") {
    try {
      const input = req.body || {};
      const groupName = String(input.groupName ?? "").trim();
      const guests = (Array.isArray(input.guests) ? input.guests : []).map(cleanNewGuest);
      if (!groupName || !guests.length || guests[0].slot_type !== "guest" || !guests[0].name) {
        res.status(400).json({ error: "An invite needs a name and a main guest." });
        return;
      }
      const category = cleanCategory(input.category);
      const supabase = getServiceClient();
      const [invitePassword] = await createUniqueInvitePasswords(supabase, [guests[0].name]);
      const { data: group, error: groupError } = await supabase
        .from("invite_groups")
        .insert({
          group_name: groupName,
          invite_password: invitePassword,
          normalized_name: buildGroupNormalizedName(
            groupName,
            guests.map((guest) => ({ name: guest.name, customName: guest.custom_name })),
          ),
          category,
          sort_order: 0,
        })
        .select("*")
        .single();
      if (groupError) throw groupError;
      const { error: guestsError } = await supabase
        .from("invite_guests")
        .insert(guests.map((guest) => ({ ...guest, invite_group_id: group.id })));
      if (guestsError) {
        await supabase.from("invite_groups").delete().eq("id", group.id);
        throw guestsError;
      }

      // Inserting in the middle renumbers only this category; the new invite goes last unless a position is given.
      const movedIds = await moveInvite(supabase, group.id, category, input.position);
      const { notionPending } = await pushInvites(supabase, [group.id, ...movedIds], { category, hasCategory: true });
      const { data: saved, error: savedError } = await supabase.from("invite_groups").select("*").eq("id", group.id).single();
      if (savedError) throw savedError;
      const { data: savedGuests, error: savedGuestsError } = await supabase
        .from("invite_guests")
        .select("*")
        .eq("invite_group_id", group.id)
        .order("sort_order", { ascending: true });
      if (savedGuestsError) throw savedGuestsError;
      res.status(201).json({ invite: mapInviteGroup(saved, savedGuests ?? []), notionPending });
    } catch (error) {
      console.error("Unable to create invite.", error);
      res.status(500).json({ error: "Unable to create invite." });
    }
    return;
  }

  try {
    res.status(200).json({ rows: await listAdminInviteRows() });
  } catch (error) {
    console.error("Unable to load invites.", error);
    res.status(500).json({ error: "Unable to load invites." });
  }
}
