// POST rotates every invite password to a fresh guest-name + number password. Notion never stores
// passwords, so nothing needs re-syncing; guests simply get the new password in their invite.
import { createInvitePassword, createUniquePasswordForName } from "../invitePassword.js";
import { forEachConcurrent, selectAll } from "../paged.js";
import { jsonMethod, requireAdmin } from "../session.js";
import { getServiceClient } from "../supabase.js";

export function createDistinctPasswords(namesOrCount, generate = createInvitePassword) {
  const names = typeof namesOrCount === "number"
    ? Array.from({ length: Math.max(0, namesOrCount) }, () => "")
    : Array.from(namesOrCount ?? []);
  const taken = new Set();
  return names.map((name) => createUniquePasswordForName(name, taken, generate));
}

function mainGuestNameByGroup(groups, guests) {
  const firstGuestByGroup = new Map();
  const sortedGuests = [...guests]
    .filter((guest) => !guest.is_plus_one)
    .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
  for (const guest of sortedGuests) {
    if (!firstGuestByGroup.has(guest.invite_group_id) && guest.name?.trim()) {
      firstGuestByGroup.set(guest.invite_group_id, guest.name.trim());
    }
  }
  return groups.map((group) => firstGuestByGroup.get(group.id) || group.group_name || "");
}

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["POST"])) return;
  if (!requireAdmin(req, res)) return;

  try {
    const supabase = getServiceClient();
    const [groups, guests] = await Promise.all([
      selectAll(supabase, "invite_groups", "id,group_name"),
      selectAll(supabase, "invite_guests", "invite_group_id,name,is_plus_one,sort_order"),
    ]);
    const ids = groups.map((group) => group.id);
    const passwords = createDistinctPasswords(mainGuestNameByGroup(groups, guests));
    const now = new Date().toISOString();

    // Passwords are unique per row, so update row by row (a few at a time) rather than a bulk upsert.
    await forEachConcurrent(ids, async (id, index) => {
      const { error: updateError } = await supabase
        .from("invite_groups")
        .update({ invite_password: passwords[index], updated_at: now })
        .eq("id", id);
      if (updateError) throw updateError;
    });

    res.status(200).json({ updated: ids.length });
  } catch (error) {
    console.error("Unable to regenerate invite passwords.", error);
    res.status(500).json({ error: "Unable to regenerate invite passwords." });
  }
}
