// Admin side of general invite links (issue #172), at /api/admin/settings/general-invites:
//   GET                                                       links, requests, duplicates, waitingCount
//   POST  { name, category, includesDinner, ... }             create a link
//   PUT   { id, ...changed settings }                         edit a link
//   PATCH { action: "close" | "reopen", id }
//   PATCH { action: "decide", inviteGroupId, choices: [{ guestId, event, decision }] }
//   PATCH { action: "dismissDuplicate", inviteGroupId, otherInviteGroupId }
import {
    createGeneralInvite,
    decideGeneralRequests,
    dismissGeneralDuplicate,
    isMissingSchema,
    readGeneralOverview,
    setGeneralInviteClosed,
    updateGeneralInvite,
} from "../generalInvites.js";
import { jsonMethod, requireAdmin } from "../session.js";
import { getServiceClient } from "../supabase.js";

const notReady = "General links need a database update first.";

function runPatch(supabase, body) {
    switch (body.action) {
        case "close":
        case "reopen":
            return setGeneralInviteClosed(supabase, String(body.id ?? ""), body.action === "close");
        case "decide":
            return decideGeneralRequests(supabase, String(body.inviteGroupId ?? ""), body.choices);
        case "dismissDuplicate":
            return dismissGeneralDuplicate(supabase, String(body.inviteGroupId ?? ""), String(body.otherInviteGroupId ?? ""));
        default:
            return { status: 400, error: "Unknown action." };
    }
}

export default async function handler(req, res) {
    if (!jsonMethod(req, res, ["GET", "POST", "PUT", "PATCH"])) return;
    if (!requireAdmin(req, res)) return;
    res.setHeader("Cache-Control", "private, no-store");

    try {
        const supabase = getServiceClient();
        const body = req.body ?? {};

        if (req.method === "GET") {
            const overview = await readGeneralOverview(supabase);
            if (overview) res.status(200).json(overview);
            else res.status(503).json({ error: notReady });
            return;
        }

        const result =
            req.method === "POST"
                ? await createGeneralInvite(supabase, body)
                : req.method === "PUT"
                  ? await updateGeneralInvite(supabase, String(body.id ?? ""), body)
                  : await runPatch(supabase, body);
        if (result.error) res.status(result.status).json({ error: result.error });
        else res.status(req.method === "POST" ? 201 : 200).json(result);
    } catch (error) {
        if (isMissingSchema(error)) {
            res.status(503).json({ error: notReady });
            return;
        }
        console.error("General invites error:", error);
        res.status(500).json({ error: "Unable to save the general links." });
    }
}
