// One function for all settings routes keeps the deployment under the
// Hobby plan's 12-function limit. URLs are unchanged: /api/admin/settings/<name>.
import activeEvent from "../_lib/settings/active-event.js";
import generalInvites from "../_lib/settings/general-invites.js";
import inviteMessages from "../_lib/settings/invite-messages.js";
import invitePasswords from "../_lib/settings/invite-passwords.js";
import rsvp from "../_lib/settings/rsvp.js";

const handlers = {
  "active-event": activeEvent,
  "general-invites": generalInvites,
  "invite-messages": inviteMessages,
  "invite-passwords": invitePasswords,
  rsvp,
};

export default async function handler(req, res) {
  const name = Array.isArray(req.query?.name) ? req.query.name[0] : req.query?.name;
  const route = Object.hasOwn(handlers, name) ? handlers[name] : null;
  if (!route) {
    res.status(404).json({ error: "Not found." });
    return;
  }
  await route(req, res);
}
