// POST rotates every invite password to a fresh crypto-random one. Notion never stores
// passwords, so nothing needs re-syncing; guests simply get the new password in their invite.
import { createInvitePassword } from "../invitePassword.js";
import { forEachConcurrent, selectAll } from "../paged.js";
import { jsonMethod, requireAdmin } from "../session.js";
import { getServiceClient } from "../supabase.js";

export function createDistinctPasswords(count, generate = createInvitePassword) {
  const passwords = new Set();
  while (passwords.size < count) {
    passwords.add(generate());
  }
  return [...passwords];
}

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["POST"])) return;
  if (!requireAdmin(req, res)) return;

  try {
    const supabase = getServiceClient();
    const groups = await selectAll(supabase, "invite_groups", "id");
    const ids = groups.map((group) => group.id);
    const passwords = createDistinctPasswords(ids.length);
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
