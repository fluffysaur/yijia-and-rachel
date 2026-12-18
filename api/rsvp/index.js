// Guest RSVP read and submit. The invite always comes from the signed session, never the request,
// so a guest can only see or change their own invite. Replaces the anon-callable Supabase RPCs.
import { markNotionPending } from "../admin/_lib/notionPush.js";
import { jsonMethod, readBearerSession } from "../admin/_lib/session.js";
import { getServiceClient, mapInviteGroup, mapResponse } from "../admin/_lib/supabase.js";

// Only what the RSVP form needs: no admin notes, remarks, table names or Notion ids.
export function toGuestInvite(invite) {
  return {
    id: invite.id,
    groupName: invite.groupName,
    invitePassword: null,
    invitedAt: null,
    notes: null,
    hasSubmitted: invite.hasSubmitted,
    notionGroupKey: null,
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

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET", "POST", "PATCH"])) return;

  const session = readBearerSession(req);
  if (!session) {
    res.status(401).json({ error: "Your session has expired. Please sign in again." });
    return;
  }
  if (!session.inviteGroupId) {
    res.status(403).json({ error: "Sign in with your invite password to RSVP." });
    return;
  }

  try {
    const supabase = getServiceClient();

    if (req.method === "PATCH") {
      const failure = await saveNameSuggestion(supabase, session.inviteGroupId, req.body);
      if (failure) {
        res.status(failure.status).json({ error: failure.message });
        return;
      }
    }

    if (req.method === "POST") {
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
