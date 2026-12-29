// Guest RSVP read and submit. The invite always comes from the signed session, never the request,
// so a guest can only see or change their own invite. Replaces the anon-callable Supabase RPCs.
import {
  cleanReply,
  readGeneralInviteIdOf,
  readGuestGeneralInvite,
  replyMessages,
  saveGeneralReply,
} from "../admin/_lib/generalInvites.js";
import { replyFromDraft } from "../admin/_lib/generalReply.js";
import { markNotionPending } from "../admin/_lib/notionPush.js";
import { isRateLimited, recordFailedAttempt, replyLimitKey, sendRateLimited } from "../admin/_lib/rateLimit.js";
import { createSessionToken, jsonMethod, readBearerSession } from "../admin/_lib/session.js";
import { getServiceClient, mapInviteGroup, mapResponse, readInviteRole } from "../admin/_lib/supabase.js";

// Only what the RSVP form needs: no admin notes, mobile number, remarks, table names or Notion ids.
export function toGuestInvite(invite) {
  return {
    id: invite.id,
    groupName: invite.groupName,
    invitePassword: null,
    invitedAt: null,
    notes: null,
    hasSubmitted: invite.hasSubmitted,
    notionGroupKey: null,
    generalInviteId: invite.generalInviteId,
    guests: invite.guests.map((guest) => ({
      id: guest.id,
      sortOrder: guest.sortOrder,
      name: guest.name,
      isPlusOne: guest.isPlusOne,
      slotType: guest.slotType,
      customName: guest.customName,
      churchInvited: guest.churchInvited,
      dinnerInvited: guest.dinnerInvited,
      churchAttending: guest.churchAttending,
      dinnerAttending: guest.dinnerAttending,
      dinnerMeal: guest.dinnerMeal,
      dietaryPreference: guest.dietaryPreference,
      remarks: "",
      churchCheckedIn: guest.churchCheckedIn,
      dinnerCheckedIn: guest.dinnerCheckedIn,
      notionPageId: null,
      tableName: null,
      suggestedName: guest.suggestedName,
      childAge: guest.childAge,
      churchRequest: guest.churchRequest,
      dinnerRequest: guest.dinnerRequest,
    })),
  };
}

async function readInviteWithRsvp(supabase, inviteGroupId) {
  const [{ data: inviteRow, error: inviteError }, { data: guestRows, error: guestError }, { data: rsvpRow, error: rsvpError }] =
    await Promise.all([
      supabase.from("invite_groups").select("*").eq("id", inviteGroupId).maybeSingle(),
      supabase.from("invite_guests").select("*").eq("invite_group_id", inviteGroupId).order("sort_order", { ascending: true }),
      supabase.from("rsvp_responses").select("*").eq("invite_group_id", inviteGroupId).maybeSingle(),
    ]);
  if (inviteError) throw inviteError;
  if (guestError) throw guestError;
  if (rsvpError) throw rsvpError;
  if (!inviteRow) return null;

  return {
    // A reply that came through a general link: the rules for changing it, and the guest's own password so
    // they can find their personal link again. Ordinary invites never get theirs back.
    ...(inviteRow.general_invite_id
      ? {
          generalInvite: await readGuestGeneralInvite(supabase, inviteRow.general_invite_id),
          invitePassword: inviteRow.invite_password,
        }
      : {}),
    inviteGroup: toGuestInvite(mapInviteGroup({ ...inviteRow, has_submitted: Boolean(rsvpRow) }, guestRows ?? [])),
    rsvp: rsvpRow ? mapResponse(rsvpRow) : null,
  };
}

function cleanGuests(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((guest) => guest && typeof guest.guestId === "string")
    .map((guest) => ({
      guestId: guest.guestId,
      customName: typeof guest.customName === "string" ? guest.customName : "",
      churchAttending: Boolean(guest.churchAttending),
      dinnerAttending: Boolean(guest.dinnerAttending),
      dinnerMeal: typeof guest.dinnerMeal === "string" ? guest.dinnerMeal : "",
      dietaryPreference: typeof guest.dietaryPreference === "string" ? guest.dietaryPreference : "",
    }));
}

/** Compare names the way a guest would: ignoring case and extra spaces. */
const sameName = (a, b) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Save a guest's suggested name fix (one pending per guest; a new one replaces the old). Only the
 * session invite's main guests can be fixed, and the official name is never written here.
 * Returns an error message, or null once saved.
 */
async function saveNameSuggestion(supabase, inviteGroupId, body) {
  const guestId = typeof body?.guestId === "string" ? body.guestId : "";
  const suggested = typeof body?.suggestedName === "string" ? body.suggestedName.trim().replace(/\s+/g, " ") : "";
  const { data: guest, error } = await supabase
    .from("invite_guests")
    .select("*")
    .eq("id", guestId)
    .eq("invite_group_id", inviteGroupId)
    .maybeSingle();
  if (error) throw error;
  if (!guest || guest.is_plus_one || (guest.slot_type ?? "guest") !== "guest") {
    return { status: 404, message: "We couldn't find that guest on your invite." };
  }
  if (!suggested) return { status: 400, message: "Type the name as it should read." };
  if (suggested.length > 120) return { status: 400, message: "That name is too long." };
  if (sameName(suggested, String(guest.name ?? ""))) return { status: 400, message: "That's how we have it already." };

  const { error: updateError } = await supabase
    .from("invite_guests")
    .update({ suggested_name: suggested, suggested_name_at: new Date().toISOString() })
    .eq("id", guest.id)
    .eq("invite_group_id", inviteGroupId);
  if (updateError) throw updateError;
  return null;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Save a general reply unless this connection has sent too many. Answers the request and returns null on failure. */
async function saveReply(req, res, supabase, options) {
  const limitKey = replyLimitKey(req);
  if (await isRateLimited(supabase, limitKey)) {
    sendRateLimited(res, replyMessages.rateLimited);
    return null;
  }
  await recordFailedAttempt(supabase, limitKey);
  const saved = await saveGeneralReply(supabase, options);
  if (!saved.error) return saved;
  res.status(saved.status).json({ error: saved.error });
  return null;
}

/** A guest on a general link who has no invite yet: GET the link's rules, POST the reply that creates the invite. */
async function handleGeneralInvite(req, res, supabase, generalInviteId) {
  if (req.method === "GET") {
    const generalInvite = await readGuestGeneralInvite(supabase, generalInviteId);
    if (generalInvite) res.status(200).json({ generalInvite });
    else res.status(404).json({ error: replyMessages.missing });
    return;
  }

  // The key makes a double tap or a retry after a lost answer return the first invite.
  const submissionKey = req.body?.submissionKey;
  if (req.method !== "POST" || typeof submissionKey !== "string" || !uuidPattern.test(submissionKey)) {
    res.status(400).json({ error: "Your reply could not be read. Please reload and try again." });
    return;
  }
  const saved = await saveReply(req, res, supabase, {
    generalInviteId,
    submissionKey,
    createReply: () => cleanReply(req.body),
  });
  if (!saved) return;

  const role = await readInviteRole(supabase, saved.inviteGroupId);
  res.status(saved.alreadySaved ? 200 : 201).json({
    ...(await readInviteWithRsvp(supabase, saved.inviteGroupId)),
    session: createSessionToken(role, String(saved.inviteGroupId)),
    invitePassword: saved.invitePassword,
    alreadySaved: saved.alreadySaved,
  });
}

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET", "POST", "PATCH"])) return;

  const session = readBearerSession(req);
  if (!session) {
    res.status(401).json({ error: "Your session has expired. Please sign in again." });
    return;
  }
  if (!session.inviteGroupId && !session.generalInviteId) {
    res.status(403).json({ error: "Sign in with your invite password to RSVP." });
    return;
  }

  try {
    const supabase = getServiceClient();

    if (!session.inviteGroupId) {
      await handleGeneralInvite(req, res, supabase, session.generalInviteId);
      return;
    }

    const generalInviteId = req.method === "POST" ? await readGeneralInviteIdOf(supabase, session.inviteGroupId) : null;
    if (generalInviteId) {
      // Changing a reply that came through a general link follows the link's rules. The older form sends `guests`.
      const saved = await saveReply(req, res, supabase, {
        generalInviteId,
        inviteGroupId: session.inviteGroupId,
        createReply: (current) =>
          Array.isArray(req.body?.people)
            ? cleanReply(req.body)
            : {
                ...replyFromDraft(current, cleanGuests(req.body?.guests)),
                generalNotes: typeof req.body?.generalNotes === "string" ? req.body.generalNotes.trim() : "",
              },
      });
      if (!saved) return;
    }

    if (req.method === "PATCH") {
      const failure = await saveNameSuggestion(supabase, session.inviteGroupId, req.body);
      if (failure) {
        res.status(failure.status).json({ error: failure.message });
        return;
      }
    }

    if (req.method === "POST" && !generalInviteId) {
      const { error } = await supabase.rpc("submit_guest_rsvp", {
        payload: {
          invite_group_id: session.inviteGroupId,
          responder_name: typeof req.body?.responderName === "string" ? req.body.responderName : "",
          general_notes: typeof req.body?.generalNotes === "string" ? req.body.generalNotes : "",
          guests: cleanGuests(req.body?.guests),
        },
      });
      if (error) {
        // submit_guest_rsvp raises readable messages (deadline passed, missing +1 name, etc.).
        res.status(400).json({ error: error.message || "Unable to submit RSVP." });
        return;
      }

      // The RSVP is saved; it reaches Notion with the admin's next update. A failure here never reaches guests.
      try {
        await markNotionPending(supabase, { groupIds: [session.inviteGroupId] });
      } catch (markError) {
        console.error("Unable to flag the RSVP for Notion.", markError);
      }
    }

    const result = await readInviteWithRsvp(supabase, session.inviteGroupId);
    if (!result) {
      res.status(404).json({ error: "Invite not found." });
      return;
    }
    res.status(200).json(result);
  } catch (error) {
    console.error("RSVP error:", error);
    res.status(500).json({ error: "Unable to load your RSVP right now." });
  }
}
