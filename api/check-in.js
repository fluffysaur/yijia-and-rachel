import { normalizeInvitePassword } from "./admin/_lib/invitePassword.js";
import { clientIp, isRateLimited, recordFailedAttempt, sendRateLimited } from "./admin/_lib/rateLimit.js";
import { jsonMethod, readBearerSession } from "./admin/_lib/session.js";
import { findInviteGroupByPassword, getServiceClient, mapInviteGroup } from "./admin/_lib/supabase.js";
import { toGuestInvite } from "./rsvp/index.js";

function getDisplayName(guest) {
  if (guest.isPlusOne && guest.customName?.trim()) {
    return guest.customName.trim();
  }
  return guest.name.trim() || (guest.isPlusOne ? "Plus One" : "Guest");
}

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET", "POST", "PUT"])) return;

  if (req.query?.invitePassword !== undefined) {
    res.status(400).json({ error: "Invite password must not be sent in the query string." });
    return;
  }

  try {
    const supabase = getServiceClient();
    const session = readBearerSession(req);

    if (req.method === "GET" || req.method === "POST") {
      const isPost = req.method === "POST";
      const body = isPost && req.body && typeof req.body === "object" ? req.body : {};
      const invitePassword = isPost && typeof body.invitePassword === "string" ? body.invitePassword.trim() : "";
      const rawGroupId = isPost ? body.inviteGroupId : req.query?.inviteGroupId;
      const requestedGroupId = typeof rawGroupId === "string" ? rawGroupId.trim() : "";
      const targetGroupId = session?.inviteGroupId || requestedGroupId;

      let inviteGroupRow = null;

      if (invitePassword) {
        if (await isRateLimited(supabase, clientIp(req))) {
          sendRateLimited(res);
          return;
        }
        const match = await findInviteGroupByPassword(supabase, invitePassword);
        if (match) {
          const { data, error } = await supabase
            .from("invite_groups")
            .select("*")
            .eq("id", match.id)
            .maybeSingle();
          if (error) throw error;
          inviteGroupRow = data;
        }
        if (!inviteGroupRow) await recordFailedAttempt(supabase, clientIp(req));
      } else if (targetGroupId && (session?.role === "admin" || session?.inviteGroupId === targetGroupId)) {
        const { data, error } = await supabase
          .from("invite_groups")
          .select("*")
          .eq("id", targetGroupId)
          .maybeSingle();
        if (error) throw error;
        inviteGroupRow = data;
      }

      if (!inviteGroupRow) {
        res.status(401).json({ error: "Invalid password or session." });
        return;
      }

      const rawEventType = isPost ? body.eventType : req.query?.eventType;
      let eventType = rawEventType === "dinner" || rawEventType === "ceremony"
        ? rawEventType
        : null;

      if (!eventType) {
        const { data: settingData } = await supabase
          .from("site_settings")
          .select("value")
          .eq("key", "active_check_in_event")
          .maybeSingle();
        eventType = settingData?.value === "dinner" ? "dinner" : "ceremony";
      }

      const [{ data: guestRows, error: guestError }, { data: rsvpRow }] = await Promise.all([
        supabase
          .from("invite_guests")
          .select("*")
          .eq("invite_group_id", inviteGroupRow.id)
          .order("sort_order", { ascending: true }),
        supabase
          .from("rsvp_responses")
          .select("id")
          .eq("invite_group_id", inviteGroupRow.id)
          .maybeSingle(),
      ]);
      if (guestError) throw guestError;

      const hasRsvp = Boolean(rsvpRow);
      const inviteGroup = mapInviteGroup({ ...inviteGroupRow, has_submitted: hasRsvp }, guestRows ?? []);

      const attendingGuests = hasRsvp
        ? inviteGroup.guests.filter((g) => (eventType === "ceremony" ? g.churchAttending : g.dinnerAttending))
        : [];

      const candidateGuests = attendingGuests.length
        ? attendingGuests
        : inviteGroup.guests.filter((g) => (eventType === "ceremony" ? g.churchInvited : g.dinnerInvited));

      const attendees = candidateGuests.map((guest) => ({
        guestId: guest.id,
        name: getDisplayName(guest),
        isPlusOne: guest.isPlusOne,
        checkedIn: eventType === "ceremony" ? guest.churchCheckedIn : guest.dinnerCheckedIn,
      }));

      const checkedInGuestIds = attendees.filter((a) => a.checkedIn).map((a) => a.guestId);

      res.status(200).json({
        inviteGroup: toGuestInvite(inviteGroup),
        eventType,
        attendees,
        checkedInGuestIds,
        hasRsvp,
      });
      return;
    }

    if (req.method === "PUT") {
      const { inviteGroupId, eventType, checkedInGuestIds, invitePassword } = req.body || {};

      if (!inviteGroupId || (eventType !== "ceremony" && eventType !== "dinner")) {
        res.status(400).json({ error: "inviteGroupId and valid eventType are required." });
        return;
      }

      let authorized = session?.role === "admin" || session?.inviteGroupId === inviteGroupId;

      if (!authorized && invitePassword) {
        if (await isRateLimited(supabase, clientIp(req))) {
          sendRateLimited(res);
          return;
        }
        const { data: group, error: groupError } = await supabase
          .from("invite_groups")
          .select("id,invite_password")
          .eq("id", inviteGroupId)
          .maybeSingle();
        if (groupError) throw groupError;
        const normalizedInput = normalizeInvitePassword(String(invitePassword));
        if (group && normalizedInput && normalizeInvitePassword(group.invite_password) === normalizedInput) {
          authorized = true;
        } else {
          await recordFailedAttempt(supabase, clientIp(req));
        }
      }

      if (!authorized) {
        res.status(403).json({ error: "You are not authorized to check in for this group." });
        return;
      }

      const checkedSet = new Set(Array.isArray(checkedInGuestIds) ? checkedInGuestIds.map(String) : []);
      const column = eventType === "ceremony" ? "church_checked_in" : "dinner_checked_in";
      const now = new Date().toISOString();

      const { data: guests, error: fetchError } = await supabase
        .from("invite_guests")
        .select("id")
        .eq("invite_group_id", inviteGroupId);
      if (fetchError) throw fetchError;

      const checkedIds = (guests ?? []).map((g) => g.id).filter((id) => checkedSet.has(id));
      const uncheckedIds = (guests ?? []).map((g) => g.id).filter((id) => !checkedSet.has(id));

      if (checkedIds.length) {
        const { error } = await supabase
          .from("invite_guests")
          .update({ [column]: true, updated_at: now })
          .in("id", checkedIds);
        if (error) throw error;
      }

      if (uncheckedIds.length) {
        const { error } = await supabase
          .from("invite_guests")
          .update({ [column]: false, updated_at: now })
          .in("id", uncheckedIds);
        if (error) throw error;
      }

      res.status(200).json({ ok: true });
      return;
    }
  } catch (error) {
    console.error("Check-in error:", error);
    res.status(500).json({ error: error instanceof Error ? error.message : "Unable to process check-in." });
  }
}
