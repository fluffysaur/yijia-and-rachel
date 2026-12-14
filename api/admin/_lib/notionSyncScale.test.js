// Issue #17: with more than 1,000 guest rows, a truncated read made every sync re-insert
// existing guests (unique violation) and the admin list showed groups with no guests.
import { describe, expect, it } from "vitest";
import { applyDiff, loadExisting } from "../notion-sync.js";
import { invitePasswordWords, normalizeInvitePassword } from "./invitePassword.js";
import { buildPlannedGroups, diffNotionSync } from "./notionSync.js";
import { cappedSupabase } from "./testing/cappedSupabase.js";

// Placeholder guests only: the repo is public.
function notionRows(count) {
  return Array.from({ length: count }, (_, index) => ({
    pageId: `page-${index}`,
    name: `Guest ${index}`,
    church: true,
    dinner: index % 2 === 0,
    churchPlusOnes: index % 5 === 0 ? 1 : 0,
    dinnerPlusOnes: 0,
    churchKids: 0,
    dinnerKids: 0,
    tableName: null,
  }));
}

function emptyDb() {
  return cappedSupabase({ invite_groups: [], invite_guests: [], rsvp_responses: [] });
}

async function sync(supabase, planned) {
  const diff = diffNotionSync(planned, await loadExisting(supabase));
  await applyDiff(supabase, { diff, planned });
  return diff;
}

describe("Notion sync with more than 1,000 guest rows", () => {
  const planned = buildPlannedGroups(notionRows(1400));
  const totalGuests = planned.groups.reduce((total, group) => total + group.guests.length, 0);

  it("creates every group and guest in batched requests", async () => {
    const supabase = emptyDb();
    await sync(supabase, planned);

    expect(totalGuests).toBeGreaterThan(1000);
    expect(supabase.tables.invite_groups).toHaveLength(planned.groups.length);
    expect(supabase.tables.invite_guests).toHaveLength(totalGuests);
    const groupsWithGuests = new Set(supabase.tables.invite_guests.map((guest) => guest.invite_group_id));
    expect(groupsWithGuests.size).toBe(planned.groups.length);

    const passwords = supabase.tables.invite_groups.map((group) => group.invite_password);
    expect(new Set(passwords.map(normalizeInvitePassword)).size).toBe(passwords.length);
    expect(passwords[0]).toMatch(/^guest-0-[a-z]+$/);
    expect(invitePasswordWords).toContain(passwords[0].split("-").at(-1));

    const inserts = supabase.requests.filter((request) => request.op === "insert");
    expect(inserts.length).toBeLessThanOrEqual(10);
  });

  it("sees every existing guest on the next sync, so nothing is re-inserted", async () => {
    const supabase = emptyDb();
    await sync(supabase, planned);

    const again = diffNotionSync(planned, await loadExisting(supabase));
    expect(again.groupCreates).toHaveLength(0);
    expect(again.guestInserts).toHaveLength(0);
    expect(again.guestDeletes).toHaveLength(0);
    expect(again.groupDeletes).toHaveLength(0);
  });

  it("heals a partial sync that created groups but no guests", async () => {
    const supabase = emptyDb();
    await sync(supabase, planned);
    // Simulate the earlier failure mode: guests missing for half the groups.
    const emptiedIds = new Set(
      supabase.tables.invite_groups.filter((_, index) => index % 2 === 0).map((group) => group.id),
    );
    supabase.tables.invite_guests = supabase.tables.invite_guests.filter((guest) => !emptiedIds.has(guest.invite_group_id));

    const diff = await sync(supabase, planned);
    expect(diff.groupCreates).toHaveLength(0);
    expect(diff.guestInserts.length).toBeGreaterThan(0);
    expect(supabase.tables.invite_guests).toHaveLength(totalGuests);
    expect(new Set(supabase.tables.invite_guests.map((guest) => guest.notion_page_id)).size).toBe(totalGuests);
  });

  it("gives same-name Notion guests distinct words and keeps existing passwords when names change", async () => {
    const supabase = cappedSupabase({
      invite_groups: [
        {
          id: "existing-1",
          group_name: "Old Name",
          notion_group_key: "solo:page-existing",
          invite_password: "rose-sage-lake-1234",
          invited_at: null,
        },
      ],
      invite_guests: [
        {
          id: "existing-guest-1",
          invite_group_id: "existing-1",
          name: "Old Name",
          is_plus_one: false,
          slot_type: "guest",
          notion_page_id: "page-existing",
          church_invited: true,
          dinner_invited: false,
          sort_order: 0,
        },
      ],
      rsvp_responses: [],
    });

    const nextPlanned = buildPlannedGroups([
      { pageId: "page-existing", name: "Renamed Guest", church: true, dinner: false, churchPlusOnes: 0, dinnerPlusOnes: 0, churchKids: 0, dinnerKids: 0, tableName: null },
      { pageId: "page-dup-1", name: "Marcus Lee", church: true, dinner: false, churchPlusOnes: 0, dinnerPlusOnes: 0, churchKids: 0, dinnerKids: 0, tableName: null },
      { pageId: "page-dup-2", name: "Marcus Lee", church: true, dinner: false, churchPlusOnes: 0, dinnerPlusOnes: 0, churchKids: 0, dinnerKids: 0, tableName: null },
    ]);

    await sync(supabase, nextPlanned);

    const existing = supabase.tables.invite_groups.find((g) => g.id === "existing-1");
    expect(existing.group_name).toBe("Renamed Guest");
    expect(existing.invite_password).toBe("rose-sage-lake-1234");

    const marcusPasswords = supabase.tables.invite_groups
      .filter((g) => g.group_name === "Marcus Lee")
      .map((g) => g.invite_password);
    expect(marcusPasswords).toHaveLength(2);
    expect(marcusPasswords[0]).toMatch(/^marcus-lee-[a-z]+$/);
    expect(marcusPasswords[1]).toMatch(/^marcus-lee-[a-z]+$/);
    expect(marcusPasswords[0]).not.toBe(marcusPasswords[1]);
  });
});
