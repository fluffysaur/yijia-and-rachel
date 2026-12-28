// Stands in for the save_general_reply SQL function on a cappedSupabase database, step for step. It runs
// without a pause, like the real one does under its lock on the link. The SQL itself is not executed here.
let nextId = 0;

export function saveGeneralReplyRpc(db, payload) {
    const { general_invites, invite_groups, invite_guests, rsvp_responses, site_settings } = db.tables;
    const link = general_invites.find((row) => row.id === payload.general_invite_id);
    if (!link) return { status: "not_found" };
    const isNew = payload.invite_group_id === undefined;
    let group;
    if (isNew) {
        group = invite_groups.find((row) => row.submission_key === payload.submission_key);
        if (group) {
            return group.general_invite_id === link.id
                ? { status: "duplicate", invite_group_id: group.id }
                : { status: "not_found" };
        }
        if (link.closed_at) return { status: "closed" };
    } else {
        group = invite_groups.find((row) => row.id === payload.invite_group_id && row.general_invite_id === link.id);
        if (!group) return { status: "not_found" };
    }
    const deadline = (site_settings ?? []).find((row) => row.key === "rsvp_deadline")?.value;
    if (deadline && Date.now() >= Date.parse(deadline)) return { status: "deadline" };
    if (link.updated_at !== payload.expected_link_updated_at) return { status: "changed" };

    if (!isNew) {
        const state = invite_guests
            .filter((row) => row.invite_group_id === group.id)
            .map((row) => [
                row.id,
                [
                    row.church_invited,
                    row.church_attending,
                    row.church_request ?? null,
                    row.dinner_invited,
                    row.dinner_attending,
                    row.dinner_request ?? null,
                ],
            ]);
        // Through JSON, as the payload arrives in the database.
        const expected = JSON.parse(JSON.stringify(payload.expected_people));
        const same = state.length === Object.keys(expected).length
            && state.every(([id, values]) => JSON.stringify(values) === JSON.stringify(expected[id]));
        if (!same) return { status: "changed" };
    }

    const onLink = new Set(invite_groups.filter((row) => row.general_invite_id === link.id).map((row) => row.id));
    const seats = (column) => invite_guests.filter((row) => onLink.has(row.invite_group_id) && row[column]).length;
    if (
        (link.church_seat_limit != null && seats("church_attending") !== payload.expected_church_seats) ||
        (link.dinner_seat_limit != null && seats("dinner_attending") !== payload.expected_dinner_seats)
    ) {
        return { status: "changed" };
    }

    if (isNew) {
        const inCategory = invite_groups.filter((row) => (row.category ?? null) === (link.category ?? null));
        group = {
            id: `reply-${(nextId += 1)}`,
            group_name: payload.group_name,
            normalized_name: payload.normalized_name,
            invite_password: payload.invite_password,
            category: link.category ?? null,
            sort_order: Math.max(-1, ...inCategory.map((row) => row.sort_order ?? 0)) + 1,
            general_invite_id: link.id,
            mobile: payload.mobile ?? null,
            submission_key: payload.submission_key,
            duplicate_dismissed_ids: [],
        };
        invite_groups.push(group);
    } else if ("mobile" in payload) {
        group.mobile = payload.mobile;
    }

    const response = rsvp_responses.find((row) => row.invite_group_id === group.id);
    const now = new Date().toISOString();
    if (response) {
        response.responder_name = payload.responder_name;
        if ("general_notes" in payload) response.general_notes = payload.general_notes;
        response.updated_at = now;
    } else {
        rsvp_responses.push({
            id: `rsvp-${group.id}`,
            invite_group_id: group.id,
            responder_name: payload.responder_name,
            general_notes: payload.general_notes ?? "",
            submitted_at: now,
            updated_at: now,
            source: "site",
        });
    }

    const removed = new Set(payload.removed_guest_ids ?? []);
    db.tables.invite_guests = invite_guests.filter(
        (row) => !(row.invite_group_id === group.id && row.is_plus_one && removed.has(row.id)),
    );
    for (const person of payload.people) {
        const { id, ...values } = person;
        if (id === null) {
            db.tables.invite_guests.push({ ...values, id: `person-${(nextId += 1)}`, invite_group_id: group.id });
        } else {
            const { custom_name, child_age, dinner_meal, dietary_preference } = values;
            const { church_invited, church_attending, church_request, dinner_invited, dinner_attending, dinner_request } = values;
            Object.assign(db.tables.invite_guests.find((row) => row.id === id && row.invite_group_id === group.id), {
                custom_name, child_age, dinner_meal, dietary_preference,
                church_invited, church_attending, church_request, dinner_invited, dinner_attending, dinner_request,
            });
        }
    }
    return { status: "saved", invite_group_id: group.id };
}
