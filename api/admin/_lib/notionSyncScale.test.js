// Issue #17: with more than 1,000 guest rows, a truncated read made every sync re-insert
// existing guests (unique violation) and the admin list showed groups with no guests.
import { describe, expect, it } from "vitest";
import { applyDiff, loadExisting } from "../notion-sync.js";
import { buildPlannedGroups, diffNotionSync } from "./notionSync.js";
import { cappedSupabase } from "./testing/cappedSupabase.js";

// Placeholder guests only: the repo is public.
function notionRows(count) {
  return Array.from({ length: count }, (_, index) => ({
    pageId: `page-${index}`,
    name: `Guest ${index}`,
    inviteGroup: index % 4 === 0 ? `Family ${Math.floor(index / 8)}` : "",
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
    expect(new Set(passwords).size).toBe(passwords.length);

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
    // Simulate the earlier failure mode: guests missing for every solo group.
    const soloIds = new Set(
      supabase.tables.invite_groups.filter((group) => group.notion_group_key.startsWith("solo:")).map((group) => group.id),
    );
    supabase.tables.invite_guests = supabase.tables.invite_guests.filter((guest) => !soloIds.has(guest.invite_group_id));

    const diff = await sync(supabase, planned);
    expect(diff.groupCreates).toHaveLength(0);
    expect(diff.guestInserts.length).toBeGreaterThan(0);
    expect(supabase.tables.invite_guests).toHaveLength(totalGuests);
    expect(new Set(supabase.tables.invite_guests.map((guest) => guest.notion_page_id)).size).toBe(totalGuests);
  });
});
