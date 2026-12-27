import { describe, expect, it } from "vitest";
import {
  applyGuestEdits,
  buildPlannedGroups,
  diffNotionSync,
  notionReply,
  parseNotionPage,
} from "./notionSync.js";

function notionPage(id, props) {
  const {
    name = "",
    group = "",
    church = true,
    dinner = false,
    churchPlusOnes = null,
    dinnerPlusOnes = null,
    churchKids = null,
    dinnerKids = null,
    table = null,
    rsvp = null,
    churchPlusOne,
    dinnerPlusOne,
    plusOneName,
    kidsNames,
    editedAt,
    dietary,
    notes,
    category,
    sort,
  } = props;
  // The new columns are added only when given, so the default page has the old (pre-migration) shape.
  const newColumns = {
    ...(churchPlusOne === undefined ? {} : { "Church +1": { type: "checkbox", checkbox: churchPlusOne } }),
    ...(dinnerPlusOne === undefined ? {} : { "Dinner +1": { type: "checkbox", checkbox: dinnerPlusOne } }),
    ...(plusOneName === undefined
      ? {}
      : { "Plus One Name": { type: "rich_text", rich_text: plusOneName ? [{ plain_text: plusOneName }] : [] } }),
    ...(kidsNames === undefined
      ? {}
      : { "Kids Names": { type: "rich_text", rich_text: kidsNames ? [{ plain_text: kidsNames }] : [] } }),
  };
  return {
    object: "page",
    id,
    ...(editedAt === undefined ? {} : { last_edited_time: editedAt }),
    properties: {
      ...newColumns,
      ...(category === undefined ? {} : { Category: { type: "select", select: category ? { name: category } : null } }),
      ...(sort === undefined ? {} : { Sort: { type: "number", number: sort } }),
      ...(dietary === undefined
        ? {}
        : { "Dietary Restrictions": { type: "multi_select", multi_select: dietary.map((name) => ({ name })) } }),
      ...(notes === undefined ? {} : { Notes: { type: "rich_text", rich_text: [{ plain_text: notes }] } }),
      "Guest Name": { type: "title", title: name ? [{ plain_text: name }] : [] },
      "Invite Group": { type: "rich_text", rich_text: group ? [{ plain_text: group }] : [] },
      Church: { type: "checkbox", checkbox: church },
      Dinner: { type: "checkbox", checkbox: dinner },
      "Church +1s": { type: "number", number: churchPlusOnes },
      "Dinner +1s": { type: "number", number: dinnerPlusOnes },
      "Church Kids": { type: "number", number: churchKids },
      "Dinner Kids": { type: "number", number: dinnerKids },
      Table: { type: "select", select: table ? { name: table } : null },
      RSVP: { type: "status", status: rsvp ? { name: rsvp } : null },
    },
  };
}

function plan(pages) {
  return buildPlannedGroups(pages.map(parseNotionPage));
}

describe("parseNotionPage", () => {
  it("reads title, text, checkbox and number properties", () => {
    const row = parseNotionPage(
      notionPage("p1", { name: " Guest A ", dinner: true, churchPlusOnes: 1, dinnerKids: 2.7 }),
    );
    expect(row).toEqual({
      category: null,
      sortValue: null,
      pageId: "p1",
      name: "Guest A",
      church: true,
      dinner: true,
      churchPlusOnes: 1,
      dinnerPlusOnes: 0,
      churchKids: 0,
      dinnerKids: 2,
      tableName: null,
      rsvpStatus: null,
      plusOneName: null,
      kidsNames: [],
      dietary: "",
      lastEditedTime: null,
    });
  });

  it("reads the RSVP status", () => {
    expect(parseNotionPage(notionPage("p1", { name: "A", rsvp: "Not Attending" })).rsvpStatus).toBe("Not Attending");
  });

  it("reads the Table select, trimming blanks to null", () => {
    expect(parseNotionPage(notionPage("p1", { name: "A", table: " Table 3 " })).tableName).toBe("Table 3");
    expect(parseNotionPage(notionPage("p1", { name: "A", table: "  " })).tableName).toBeNull();
  });
});

describe("buildPlannedGroups", () => {
  it("makes one invite per row, named after the main guest and ignoring an old Invite Group value", () => {
    const { groups } = plan([
      notionPage("p1", { name: "Guest A", group: "Family A" }),
      notionPage("p2", { name: "Guest B", group: "Family A" }),
    ]);
    expect(groups.map((group) => [group.key, group.groupName, group.guests.length])).toEqual([
      ["solo:p1", "Guest A", 1],
      ["solo:p2", "Guest B", 1],
    ]);
  });

  it("skips rows invited to neither event and rows without a name", () => {
    const { groups, stats, warnings } = plan([
      notionPage("p1", { name: "Guest A", church: false, dinner: false }),
      notionPage("p2", { name: "" }),
      notionPage("p3", { name: "Guest C" }),
    ]);
    expect(groups).toHaveLength(1);
    expect(stats).toMatchObject({ notionRows: 3, notInvited: 1, missingName: 1 });
    expect(warnings).toEqual([expect.stringContaining("no Guest Name")]);
  });

  it("creates per-event +1 and kid slots after the main guest", () => {
    const { groups } = plan([
      notionPage("p1", {
        name: "Guest A",
        dinner: true,
        churchPlusOnes: 1,
        dinnerPlusOnes: 1,
        churchKids: 2,
        dinnerKids: 0,
      }),
    ]);
    const guests = groups[0].guests;
    expect(guests.map((guest) => [guest.key, guest.slotType, guest.churchInvited, guest.dinnerInvited])).toEqual([
      ["p1", "guest", true, true],
      ["p1:plus_one:1", "plus_one", true, true],
      ["p1:child:1", "child", true, false],
      ["p1:child:2", "child", true, false],
    ]);
    expect(guests.map((guest) => guest.sortOrder)).toEqual([0, 1, 2, 3]);
    expect(guests[1]).toMatchObject({ name: "Plus One", isPlusOne: true });
    expect(guests[2]).toMatchObject({ name: "Child", isPlusOne: true });
  });

  it("seats +1 and kid slots at their host row's table", () => {
    const { groups } = plan([
      notionPage("p1", { name: "Guest A", dinner: true, dinnerPlusOnes: 1, dinnerKids: 1, table: "Table 2" }),
    ]);
    expect(groups[0].guests.map((guest) => guest.tableName)).toEqual(["Table 2", "Table 2", "Table 2"]);
  });

  it("does not invite slots to an event the host row is not invited to", () => {
    const { groups } = plan([notionPage("p1", { name: "Guest A", dinner: false, dinnerPlusOnes: 1 })]);
    expect(groups[0].guests[1]).toMatchObject({ churchInvited: false, dinnerInvited: false });
  });
});

function existingGuest(id, overrides = {}) {
  return {
    id,
    name: "Guest",
    isPlusOne: false,
    slotType: "guest",
    notionPageId: null,
    churchInvited: true,
    dinnerInvited: false,
    sortOrder: 0,
    ...overrides,
  };
}

function existingGroup(id, overrides = {}) {
  return { id, groupName: "Group", notionGroupKey: null, hasRsvp: false, guests: [], ...overrides };
}

describe("diffNotionSync", () => {
  it("creates groups and guests that are new", () => {
    const planned = plan([notionPage("p1", { name: "Guest A" })]);
    const diff = diffNotionSync(planned, []);
    expect(diff.groupCreates).toEqual([
      { ref: "new:solo:p1", groupName: "Guest A", notionGroupKey: "solo:p1", category: null, sortOrder: 0 },
    ]);
    expect(diff.guestInserts).toEqual([
      expect.objectContaining({ groupRef: "new:solo:p1", name: "Guest A", notionPageId: "p1" }),
    ]);
    expect(diff.flaggedCount).toBe(0);
  });

  it("is a no-op when everything already matches by Notion keys", () => {
    const planned = plan([notionPage("p1", { name: "Guest A" })]);
    const existing = [
      existingGroup("g1", {
        groupName: "Guest A",
        notionGroupKey: "solo:p1",
        guests: [existingGuest("x1", { name: "Guest A", notionPageId: "p1" })],
      }),
    ];
    const diff = diffNotionSync(planned, existing);
    expect(diff.groupCreates).toEqual([]);
    expect(diff.groupUpdates).toEqual([]);
    expect(diff.groupDeletes).toEqual([]);
    expect(diff.guestInserts).toEqual([]);
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.guestDeletes).toEqual([]);
  });

  it("links unlinked website groups and guests by name on first sync", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", churchPlusOnes: 1 })]);
    const existing = [
      existingGroup("g1", {
        groupName: "guest a",
        hasRsvp: true,
        guests: [
          existingGuest("x1", { name: "guest a" }),
          existingGuest("x2", { name: "Plus One", isPlusOne: true, slotType: "plus_one", sortOrder: 1 }),
        ],
      }),
    ];
    const diff = diffNotionSync(planned, existing);
    expect(diff.groupCreates).toEqual([]);
    expect(diff.groupUpdates).toEqual([
      expect.objectContaining({ id: "g1", groupName: "Guest A", notionGroupKey: "solo:p1" }),
    ]);
    expect(diff.guestUpdates.map((update) => [update.id, update.fields.notionPageId])).toEqual([
      ["x1", "p1"],
      ["x2", "p1:plus_one:1"],
    ]);
    expect(diff.guestDeletes).toEqual([]);
    expect(diff.flaggedCount).toBe(0);
  });

  it("falls back to guest-name overlap when group names differ on first sync", () => {
    const planned = plan([notionPage("p1", { name: "Guest A" })]);
    const existing = [
      existingGroup("g1", { groupName: "Old Name", guests: [existingGuest("x1", { name: "Guest A" })] }),
    ];
    const diff = diffNotionSync(planned, existing);
    expect(diff.groupUpdates[0]).toMatchObject({ id: "g1", groupName: "Guest A" });
    expect(diff.groupUpdates[0].changes).toContain('name "Old Name" → "Guest A"');
  });

  it("reports invite changes on linked guests", () => {
    const planned = plan([notionPage("p1", { name: "Guest A2", dinner: true })]);
    const existing = [
      existingGroup("g1", {
        groupName: "Guest A",
        notionGroupKey: "solo:p1",
        guests: [existingGuest("x1", { name: "Guest A", notionPageId: "p1" })],
      }),
    ];
    const diff = diffNotionSync(planned, existing);
    expect(diff.guestUpdates).toHaveLength(1);
    expect(diff.guestUpdates[0].changes).toEqual(['name "Guest A" → "Guest A2"', "dinner invited"]);
    expect(diff.guestUpdates[0].flagged).toBe(false);
  });

  it("reports table changes and leaves matching tables alone", () => {
    const planned = plan([
      notionPage("p1", { name: "Guest A", table: "Table 5" }),
      notionPage("p2", { name: "Guest B", table: "Table 1" }),
    ]);
    const existing = [
      existingGroup("g1", {
        groupName: "Guest A",
        notionGroupKey: "solo:p1",
        guests: [
          existingGuest("x1", { name: "Guest A", notionPageId: "p1", tableName: "Table 4" }),
        ],
      }),
      existingGroup("g2", {
        groupName: "Guest B",
        notionGroupKey: "solo:p2",
        guests: [existingGuest("x2", { name: "Guest B", notionPageId: "p2", tableName: "Table 1" })],
      }),
    ];
    const diff = diffNotionSync(planned, existing);
    expect(diff.guestUpdates.map((update) => [update.id, update.changes, update.fields.tableName])).toEqual([
      ["x1", ['table "Table 4" → "Table 5"'], "Table 5"],
    ]);
  });

  it("keeps a pending website table edit for the host row and its slots", () => {
    const planned = plan([
      notionPage("p1", { name: "Guest A", dinner: true, dinnerPlusOnes: 1, table: "Table 1" }),
    ]);
    const existing = [
      existingGroup("g1", {
        groupName: "Guest A",
        notionGroupKey: "solo:p1",
        guests: [
          existingGuest("x1", {
            name: "Guest A",
            notionPageId: "p1",
            dinnerInvited: true,
            tableName: "Table 9",
            notionSyncPending: true,
          }),
          existingGuest("x2", {
            name: "Plus One",
            isPlusOne: true,
            slotType: "plus_one",
            notionPageId: "p1:plus_one:1",
            churchInvited: false,
            dinnerInvited: true,
            sortOrder: 1,
            tableName: "Table 9",
          }),
        ],
      }),
    ];
    const diff = diffNotionSync(planned, existing);
    expect(diff.guestUpdates).toEqual([]);
  });

  it("flags removals from groups that have an RSVP", () => {
    const planned = plan([notionPage("p1", { name: "Guest A" })]);
    const existing = [
      existingGroup("g1", {
        groupName: "Guest A",
        notionGroupKey: "solo:p1",
        hasRsvp: true,
        guests: [
          existingGuest("x1", { name: "Guest A", notionPageId: "p1" }),
          existingGuest("x2", { name: "Guest Gone", notionPageId: "p-gone", sortOrder: 1 }),
        ],
      }),
      existingGroup("g2", { groupName: "Website Only", hasRsvp: true, guests: [existingGuest("x3")] }),
      existingGroup("g3", { groupName: "Website Only 2", guests: [existingGuest("x4")] }),
    ];
    const diff = diffNotionSync(planned, existing);
    expect(diff.guestDeletes).toEqual([
      expect.objectContaining({ id: "x2", name: "Guest Gone", groupName: "Guest A", flagged: true }),
    ]);
    expect(diff.groupDeletes).toEqual([
      expect.objectContaining({ id: "g2", groupName: "Website Only", guestCount: 1, flagged: true }),
      expect.objectContaining({ id: "g3", groupName: "Website Only 2", flagged: false }),
    ]);
    expect(diff.flaggedCount).toBe(2);
  });

  it("splits an old shared invite into one invite per guest, moving guests instead of re-adding them", () => {
    const planned = plan([notionPage("p1", { name: "Guest A" }), notionPage("p2", { name: "Guest B" })]);
    const shared = (overrides = {}) => [
      existingGroup("g1", {
        groupName: "Family A",
        notionGroupKey: "group:family a",
        guests: [
          existingGuest("x1", { name: "Guest A", notionPageId: "p1" }),
          existingGuest("x2", { name: "Guest B", notionPageId: "p2", sortOrder: 1 }),
        ],
        ...overrides,
      }),
    ];
    const diff = diffNotionSync(planned, shared());
    expect(diff.groupCreates.map((group) => [group.ref, group.groupName])).toEqual([
      ["new:solo:p1", "Guest A"],
      ["new:solo:p2", "Guest B"],
    ]);
    expect(diff.guestUpdates.map((update) => [update.id, update.groupRef, update.movedFrom])).toEqual([
      ["x1", "new:solo:p1", "Family A"],
      ["x2", "new:solo:p2", "Family A"],
    ]);
    expect(diff.guestUpdates[0].changes).toContain('moved from "Family A"');
    expect(diff.groupDeletes).toEqual([{ id: "g1", groupName: "Family A", guestCount: 0, flagged: false }]);
    expect(diff.guestInserts).toEqual([]);
    expect(diff.guestDeletes).toEqual([]);
    expect(diff.flaggedCount).toBe(0);

    // With a website RSVP, the admin must confirm both moves and the removed invite.
    expect(diffNotionSync(planned, shared({ hasRsvp: true })).flaggedCount).toBe(3);
  });
});

describe("applyGuestEdits", () => {
  const dbGuests = [
    {
      id: "x1",
      name: "Guest A",
      is_plus_one: false,
      notion_page_id: "p1",
      church_invited: true,
      dinner_invited: false,
      sort_order: 0,
    },
  ];

  it("takes website-owned edits but keeps the guest list, names and invites", () => {
    const guests = applyGuestEdits(dbGuests, [
      {
        id: "x1",
        name: "Hacked",
        isPlusOne: true,
        churchInvited: false,
        dinnerInvited: true,
        churchAttending: true,
        dinnerAttending: true,
        dietaryPreference: "Vegetarian",
        sortOrder: 5,
      },
      { id: "", name: "Extra" },
      { id: "unknown", name: "Stranger" },
    ]);
    expect(guests).toEqual([
      expect.objectContaining({
        id: "x1",
        name: "Guest A",
        isPlusOne: false,
        churchInvited: true,
        dinnerInvited: false,
        churchAttending: true,
        dinnerAttending: false,
        dietaryPreference: "Vegetarian",
        sortOrder: 0,
      }),
    ]);
  });

  it("keeps guests that the edit left out", () => {
    expect(applyGuestEdits(dbGuests, [])).toEqual([expect.objectContaining({ id: "x1", name: "Guest A" })]);
  });
});

describe("Notion RSVP pull", () => {
  const linkedGroup = (overrides = {}, guestOverrides = {}) =>
    existingGroup("g1", {
      groupName: "Guest A",
      notionGroupKey: "solo:p1",
      guests: [existingGuest("x1", { name: "Guest A", notionPageId: "p1", dinnerInvited: true, ...guestOverrides })],
      ...overrides,
    });

  it("maps reply statuses and ignores non-replies", () => {
    expect(notionReply("Not Attending")).toEqual({ church: false, dinner: false });
    expect(notionReply("Church Only")).toEqual({ church: true, dinner: false });
    expect(notionReply("Sent")).toBeNull();
    expect(notionReply("Invited")).toBeNull();
    expect(notionReply("Save-The-Date")).toBeNull();
    expect(notionReply("Not Sent")).toBeNull();
    expect(notionReply("RSVPed")).toBeNull();
    expect(notionReply(null)).toBeNull();
  });

  it("records a Not Attending reply and an RSVP for a group with no website RSVP", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", dinner: true, rsvp: "Not Attending" })]);
    const diff = diffNotionSync(planned, [linkedGroup({}, { churchAttending: true })]);
    expect(diff.guestUpdates).toEqual([
      expect.objectContaining({
        id: "x1",
        fields: expect.objectContaining({
          rsvp: { notionRsvpStatus: "Not Attending", churchAttending: false, dinnerAttending: false },
        }),
        changes: ['RSVP "Not Attending" from Notion'],
      }),
    ]);
    expect(diff.rsvpCreates).toEqual([{ groupRef: "g1", groupName: "Guest A", responderName: "Guest A" }]);
    expect(diff.invitedUpdates).toEqual([{ groupRef: "g1", groupName: "Guest A" }]);
  });

  it("limits attendance to invited events and passes the host reply to +1 slots", () => {
    const planned = plan([
      notionPage("p1", { name: "Guest A", church: true, dinner: false, churchPlusOnes: 1, rsvp: "Attending Both" }),
    ]);
    const diff = diffNotionSync(planned, []);
    expect(diff.guestInserts.map((guest) => guest.rsvp)).toEqual([
      { notionRsvpStatus: "Attending Both", churchAttending: true, dinnerAttending: false },
      { notionRsvpStatus: "Attending Both", churchAttending: true, dinnerAttending: false },
    ]);
    expect(diff.rsvpCreates).toHaveLength(1);
  });

  it("never overrides a website RSVP", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", dinner: true, rsvp: "Not Attending" })]);
    const diff = diffNotionSync(planned, [
      linkedGroup({ hasRsvp: true, rsvpSource: "site", invitedAt: "2026-11-01T00:00:00Z" }, { churchAttending: true }),
    ]);
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.rsvpCreates).toEqual([]);
    expect(diff.rsvpDeletes).toEqual([]);
    expect(diff.invitedUpdates).toEqual([]);
  });

  it("clears a Notion-sourced reply when Notion returns to Invited", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", dinner: true, rsvp: "Invited" })]);
    const diff = diffNotionSync(planned, [
      linkedGroup(
        { rsvpSource: "notion", invitedAt: "2026-11-01T00:00:00Z" },
        { notionRsvpStatus: "Dinner Only", dinnerAttending: true },
      ),
    ]);
    expect(diff.guestUpdates).toEqual([
      expect.objectContaining({
        fields: expect.objectContaining({
          rsvp: { notionRsvpStatus: null, churchAttending: false, dinnerAttending: false },
        }),
        changes: ["Notion RSVP cleared"],
      }),
    ]);
    expect(diff.rsvpDeletes).toEqual([{ groupId: "g1", groupName: "Guest A" }]);
  });

  it("marks the invite sent for Invited and each reply", () => {
    for (const rsvp of ["Invited", "Attending Both", "Church Only", "Dinner Only", "Not Attending"]) {
      const planned = plan([notionPage("p1", { name: "Guest A", dinner: true, rsvp })]);
      const diff = diffNotionSync(planned, [linkedGroup()]);
      expect(diff.invitedUpdates, rsvp).toEqual([{ groupRef: "g1", groupName: "Guest A" }]);
    }
  });

  it("does not mark the invite sent for blank, Not Sent, Save-The-Date or the removed Sent", () => {
    for (const rsvp of [null, "Not Sent", "Save-The-Date", "Sent"]) {
      const planned = plan([notionPage("p1", { name: "Guest A", dinner: true, rsvp })]);
      const diff = diffNotionSync(planned, [linkedGroup()]);
      expect(diff.invitedUpdates, String(rsvp)).toEqual([]);
    }
  });

  it("keeps invited_at when Notion says Save-The-Date", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", dinner: true, rsvp: "Save-The-Date" })]);
    const diff = diffNotionSync(planned, [linkedGroup({ invitedAt: "2026-11-01T00:00:00Z" })]);
    expect(diff.invitedUpdates).toEqual([]);
    expect(diff.guestUpdates).toEqual([]);
  });

  it("leaves website-set attendance alone when Notion has no reply", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", dinner: true, rsvp: "Not Sent" })]);
    const diff = diffNotionSync(planned, [linkedGroup({}, { churchAttending: true })]);
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.invitedUpdates).toEqual([]);
  });

  it("is a no-op once a Notion reply is already applied", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", dinner: true, rsvp: "Dinner Only" })]);
    const diff = diffNotionSync(planned, [
      linkedGroup(
        { rsvpSource: "notion", invitedAt: "2026-11-01T00:00:00Z" },
        { notionRsvpStatus: "Dinner Only", dinnerAttending: true },
      ),
    ]);
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.rsvpCreates).toEqual([]);
    expect(diff.rsvpDeletes).toEqual([]);
  });
});

describe("+1 checkboxes and Plus One Name", () => {
  it("reads the new checkbox columns as one +1 each", () => {
    const row = parseNotionPage(
      notionPage("p1", { name: "A", dinner: true, churchPlusOne: true, dinnerPlusOne: false, plusOneName: " Pat  Lee " }),
    );
    expect(row.churchPlusOnes).toBe(1);
    expect(row.dinnerPlusOnes).toBe(0);
    expect(row.plusOneName).toBe("Pat Lee");
  });

  it("still reads the old numeric columns when the checkboxes are absent", () => {
    const row = parseNotionPage(notionPage("p1", { name: "A", dinner: true, churchPlusOnes: 2, dinnerPlusOnes: 1 }));
    expect(row.churchPlusOnes).toBe(2);
    expect(row.dinnerPlusOnes).toBe(1);
    expect(row.plusOneName).toBeNull();
  });

  it("keeps an old count above 1 when its checkbox was left unticked by the migration", () => {
    const row = parseNotionPage(notionPage("p1", { name: "A", churchPlusOnes: 2, churchPlusOne: false }));
    expect(row.churchPlusOnes).toBe(2);
  });

  it("puts the Notion name on the first +1 slot only and leaves kids unnamed", () => {
    const { groups } = plan([
      notionPage("p1", { name: "A", churchPlusOnes: 2, churchKids: 1, plusOneName: "Pat Lee" }),
    ]);
    const slots = groups[0].guests.filter((guest) => guest.isPlusOne);
    expect(slots.map((slot) => [slot.key, slot.name, slot.customName])).toEqual([
      ["p1:plus_one:1", "Plus One", "Pat Lee"],
      ["p1:plus_one:2", "Plus One", null],
      ["p1:child:1", "Child", null],
    ]);
  });

  const linkedGroup = (slotOverrides = {}) => [
    existingGroup("g1", {
      groupName: "A",
      notionGroupKey: "solo:p1",
      guests: [
        existingGuest("host", { name: "A", notionPageId: "p1" }),
        existingGuest("slot", {
          name: "Plus One",
          isPlusOne: true,
          slotType: "plus_one",
          notionPageId: "p1:plus_one:1",
          sortOrder: 1,
          customName: null,
          ...slotOverrides,
        }),
      ],
    }),
  ];

  it("pulls a Notion name into custom_name", () => {
    const diff = diffNotionSync(plan([notionPage("p1", { name: "A", churchPlusOne: true, plusOneName: "Pat Lee" })]), linkedGroup());
    expect(diff.guestUpdates).toEqual([
      expect.objectContaining({ id: "slot", changes: ['+1 name "Pat Lee" from Notion'] }),
    ]);
    expect(diff.guestUpdates[0].fields.customName).toBe("Pat Lee");
    expect(diff.plusOneNameWritebacks).toEqual([]);
  });

  it("does not change a +1 whose custom_name already matches Notion", () => {
    const diff = diffNotionSync(
      plan([notionPage("p1", { name: "A", churchPlusOne: true, plusOneName: "Pat Lee" })]),
      linkedGroup({ customName: "Pat Lee" }),
    );
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.plusOneNameWritebacks).toEqual([]);
  });

  it("keeps a guest-entered name when Notion is blank and queues it for Notion", () => {
    const diff = diffNotionSync(
      plan([notionPage("p1", { name: "A", churchPlusOne: true, plusOneName: "" })]),
      linkedGroup({ customName: "Sam Tan" }),
    );
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.plusOneNameWritebacks).toEqual(["host"]);
  });

  it("leaves an unnamed +1 unnamed so the site shows Plus One", () => {
    const diff = diffNotionSync(plan([notionPage("p1", { name: "A", churchPlusOne: true, plusOneName: "" })]), linkedGroup());
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.plusOneNameWritebacks).toEqual([]);
  });

  it("inserts new +1 slots with the Notion name", () => {
    const diff = diffNotionSync(plan([notionPage("p1", { name: "A", churchPlusOne: true, plusOneName: "Pat Lee" })]), []);
    const slot = diff.guestInserts.find((guest) => guest.slotType === "plus_one");
    expect(slot).toEqual(expect.objectContaining({ name: "Plus One", customName: "Pat Lee" }));
  });
});

describe("sync conflicts (issue #28)", () => {
  const seenAt = "2026-11-20T09:00:00.000Z";
  const notionAt = "2026-11-21T09:00:00.000Z";
  const host = (overrides = {}) =>
    existingGuest("x1", {
      name: "Guest A",
      notionPageId: "p1",
      churchInvited: false,
      dinnerInvited: true,
      tableName: "Table 9",
      notionSyncPending: true,
      notionLastEditedAt: seenAt,
      updatedAt: "2026-11-22T09:00:00+00:00",
      ...overrides,
    });
  const slot = (overrides = {}) =>
    existingGuest("x2", {
      name: "Plus One",
      isPlusOne: true,
      slotType: "plus_one",
      notionPageId: "p1:plus_one:1",
      churchInvited: false,
      dinnerInvited: true,
      sortOrder: 1,
      tableName: "Table 9",
      ...overrides,
    });
  const group = (guests, overrides = {}) =>
    existingGroup("g1", { groupName: "Guest A", notionGroupKey: "solo:p1", guests, ...overrides });
  const page = (overrides = {}) =>
    notionPage("p1", {
      name: "Guest A",
      church: false,
      dinner: true,
      table: "Table 1",
      editedAt: notionAt,
      ...overrides,
    });

  it("reads the page edit time and Notion dietary (chips plus the website's Notes line)", () => {
    const row = parseNotionPage(
      page({ dietary: ["Vegan", "None"], notes: "Call first\nWebsite dietary: no shellfish" }),
    );
    expect(row.lastEditedTime).toBe(notionAt);
    expect(row.dietary).toBe("Vegan, no shellfish");
  });

  it("does not flag a one-sided Notion edit and pulls it", () => {
    const diff = diffNotionSync(plan([page()]), [group([host({ notionSyncPending: false })])]);
    expect(diff.conflicts).toEqual([]);
    expect(diff.guestUpdates[0].fields.tableName).toBe("Table 1");
  });

  it("does not flag a one-sided website edit and keeps it for the write-back", () => {
    const diff = diffNotionSync(plan([page({ editedAt: seenAt })]), [group([host()])]);
    expect(diff.conflicts).toEqual([]);
    expect(diff.guestUpdates).toEqual([]);
  });

  it("does not treat our own push as a Notion edit (same instant, Postgres format)", () => {
    const diff = diffNotionSync(plan([page({ editedAt: seenAt })]), [
      group([host({ notionLastEditedAt: "2026-11-20T09:00:00+00:00" })]),
    ]);
    expect(diff.conflicts).toEqual([]);
    expect(diff.notionSeen).toEqual([]);
  });

  it("never flags before an edit time has been stored", () => {
    const diff = diffNotionSync(plan([page()]), [group([host({ notionLastEditedAt: null })])]);
    expect(diff.conflicts).toEqual([]);
  });

  it("flags a guest changed on both sides with both values, pre-selecting the newer edit", () => {
    const diff = diffNotionSync(plan([page()]), [group([host()])]);
    expect(diff.conflicts).toEqual([
      expect.objectContaining({
        guestId: "x1",
        name: "Guest A",
        groupName: "Guest A",
        fields: [{ field: "table", label: "Table", notion: "Table 1", website: "Table 9" }],
        notionEditedAt: notionAt,
        preferred: "website",
        choice: "website",
      }),
    ]);
    // Keeping the website leaves its table and pending flag for the write-back.
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.notionSeen).toEqual([{ id: "x1", notionLastEditedAt: notionAt }]);

    const older = diffNotionSync(plan([page()]), [group([host({ updatedAt: "2026-11-20T10:00:00Z" })])]);
    expect(older.conflicts[0].preferred).toBe("notion");
  });

  it("ignores a Notion-only change to fields the website cannot write", () => {
    const diff = diffNotionSync(plan([page({ table: "Table 9", church: true })]), [group([host()])]);
    expect(diff.conflicts).toEqual([]);
  });

  it("copies Notion's values in when the admin keeps Notion, for the host and its slots", () => {
    const planned = plan([page({ dinnerPlusOnes: 1, plusOneName: "Sam Lee" })]);
    const existing = [group([host(), slot({ customName: "Sam Tan" })])];
    const diff = diffNotionSync(planned, existing, { conflictChoices: { x1: "notion" } });
    expect(diff.conflicts[0].fields.map((entry) => entry.field)).toEqual(["table", "plusOneName"]);
    const hostUpdate = diff.guestUpdates.find((update) => update.id === "x1");
    expect(hostUpdate.fields).toMatchObject({ tableName: "Table 1", notionSyncPending: false });
    expect(hostUpdate.changes).toContain("kept Notion's Table, +1 name");
    const slotUpdate = diff.guestUpdates.find((update) => update.id === "x2");
    expect(slotUpdate.fields).toMatchObject({ tableName: "Table 1", customName: "Sam Lee" });
  });

  describe("keeping Notion's side of a conflict", () => {
    const keepNotion = (group, rsvp) =>
      diffNotionSync(plan([page({ rsvp })]), [group], { conflictChoices: { x1: "notion" } });
    const pendingOf = (diff) => diff.guestUpdates.find((update) => update.id === "x1").fields.notionSyncPending;

    it("keeps the Invited write pending for an invited guest with no website RSVP", () => {
      const invited = { invitedAt: "2026-11-21T00:00:00Z" };
      for (const rsvp of [null, "Not Sent", "Save-The-Date"]) {
        const diff = keepNotion(group([host()], invited), rsvp);
        expect(diff.conflicts).toHaveLength(1);
        expect(pendingOf(diff), String(rsvp)).toBe(true);
      }
    });

    it("clears pending when Notion already has Invited or a reply, or the invite is not sent", () => {
      const invited = { invitedAt: "2026-11-21T00:00:00Z" };
      for (const rsvp of ["Invited", "Attending Both", "RSVPed"]) {
        expect(pendingOf(keepNotion(group([host()], invited), rsvp)), rsvp).toBe(false);
      }
      expect(pendingOf(keepNotion(group([host()]), "Not Sent"))).toBe(false);
    });

    describe("with a website RSVP", () => {
      const answered = (overrides) =>
        group([host({ dinnerAttending: true, ...overrides })], { hasRsvp: true, rsvpSource: "site" });

      it("keeps the RSVP write pending when Notion has no matching reply", () => {
        for (const rsvp of [null, "Not Sent", "Save-The-Date", "Invited"]) {
          const diff = keepNotion(answered(), rsvp);
          expect(diff.conflicts[0].fields.map((entry) => entry.field)).toEqual(["table"]);
          expect(pendingOf(diff), String(rsvp)).toBe(true);
        }
      });

      it("clears pending when Notion has the same reply, or the admin takes Notion's reply", () => {
        expect(pendingOf(keepNotion(answered(), "Dinner Only"))).toBe(false);
        expect(pendingOf(keepNotion(answered(), "Not Attending"))).toBe(false);
      });
    });
  });

  it("keeps the website's +1 name when the admin keeps the website", () => {
    const planned = plan([page({ table: "Table 9", dinnerPlusOnes: 1, plusOneName: "Sam Lee" })]);
    const existing = [group([host(), slot({ customName: "Sam Tan" })])];
    const diff = diffNotionSync(planned, existing, { conflictChoices: { x1: "website" } });
    expect(diff.conflicts).toHaveLength(1);
    expect(diff.guestUpdates).toEqual([]);
  });

  it("compares RSVP and dietary for website RSVPs and can pull them from Notion", () => {
    const planned = plan([page({ table: "Table 9", rsvp: "Not Attending", dietary: ["Vegetarian"] })]);
    const existing = [
      group([host({ dinnerAttending: true, dietaryPreference: "Vegan" })], { hasRsvp: true, rsvpSource: "site" }),
    ];
    const diff = diffNotionSync(planned, existing);
    expect(diff.conflicts[0].fields).toEqual([
      { field: "rsvp", label: "RSVP", notion: "Not Attending", website: "Dinner Only" },
      { field: "dietary", label: "Dietary", notion: "Vegetarian", website: "Vegan" },
    ]);
    expect(diff.guestUpdates).toEqual([]);

    const keepNotion = diffNotionSync(planned, existing, { conflictChoices: { x1: "notion" } });
    expect(keepNotion.guestUpdates[0].fields).toMatchObject({
      dietaryPreference: "Vegetarian",
      notionSyncPending: false,
      rsvp: { notionRsvpStatus: "Not Attending", churchAttending: false, dinnerAttending: false },
    });
  });

  it("treats matching dietary text as equal regardless of order and case", () => {
    const planned = plan([page({ table: "Table 9", dietary: ["Halal", "Vegan"] })]);
    const existing = [group([host({ dietaryPreference: "vegan, halal" })], { hasRsvp: true, rsvpSource: "site" })];
    expect(diffNotionSync(planned, existing).conflicts).toEqual([]);
  });
});

describe("site-owned fields after the cutover (issue #93)", () => {
  const seenAt = "2026-11-20T09:00:00.000Z";
  const notionAt = "2026-11-21T09:00:00.000Z";
  const siteGroup = (overrides = {}, guestOverrides = {}) =>
    existingGroup("g1", {
      groupName: "Guest A",
      notionGroupKey: "solo:p1",
      category: "Family",
      sortOrder: 2,
      guests: [
        existingGuest("x1", {
          name: "Guest A",
          notionPageId: "p1",
          churchInvited: true,
          dinnerInvited: false,
          notionSyncPending: false,
          notionLastEditedAt: seenAt,
          updatedAt: "2026-11-22T09:00:00+00:00",
          ...guestOverrides,
        }),
      ],
      ...overrides,
    });
  const notionRow = (overrides = {}) =>
    notionPage("p1", { name: "Guest A", church: true, dinner: false, category: "Family", sort: 2, editedAt: notionAt, ...overrides });
  const run = (page, existing = [siteGroup()], options = {}) =>
    diffNotionSync(plan([page]), existing, { cutover: true, ...options });

  it("reads the Sort column when the row has one", () => {
    expect(parseNotionPage(notionRow()).sortValue).toBe(2);
    expect(parseNotionPage(notionPage("p1", { name: "A" })).sortValue).toBeNull();
  });

  it("reports nothing when Notion matches the website", () => {
    const diff = run(notionRow());
    expect(diff.conflicts).toEqual([]);
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.groupUpdates).toEqual([]);
  });

  it("shows a Notion edit to each site-owned field as a conflict with Notion preferred, never the order", () => {
    const diff = run(notionRow({ name: "Guest A Edited", church: false, dinner: true, category: "Friends", sort: 5 }));
    expect(diff.conflicts).toEqual([
      expect.objectContaining({
        guestId: "x1",
        preferred: "notion",
        choice: "notion",
        fields: [
          { field: "name", label: "Name", notion: "Guest A Edited", website: "Guest A" },
          { field: "churchInvited", label: "Church invite", notion: "Not invited", website: "Invited" },
          { field: "dinnerInvited", label: "Dinner invite", notion: "Invited", website: "Not invited" },
          { field: "category", label: "Category", notion: "Friends", website: "Family" },
        ],
      }),
    ]);
    expect(diff.sortWritebacks).toEqual(["x1"]);
  });

  it("preselects Notion when only Notion changed (nothing pending on the website)", () => {
    const diff = run(notionRow({ table: "Table 1" }), [siteGroup({}, { tableName: "Table 9" })]);
    expect(diff.conflicts[0]).toMatchObject({
      preferred: "notion",
      fields: [{ field: "table", notion: "Table 1", website: "Table 9" }],
    });
    expect(diff.guestUpdates).toEqual([
      expect.objectContaining({ id: "x1", fields: expect.objectContaining({ tableName: "Table 1" }) }),
    ]);
    expect(diff.groupUpdates).toEqual([]);
  });

  it("keeps the newer edit as the default when both sides changed", () => {
    const pending = { notionSyncPending: true };
    const websiteNewer = run(notionRow({ table: "Table 1" }), [siteGroup({}, { ...pending, tableName: "Table 9" })]);
    expect(websiteNewer.conflicts[0].preferred).toBe("website");
    expect(websiteNewer.guestUpdates).toEqual([]);
    expect(websiteNewer.notionSeen).toEqual([{ id: "x1", notionLastEditedAt: notionAt }]);
    const notionNewer = run(notionRow({ table: "Table 1", editedAt: "2026-11-23T09:00:00.000Z" }), [
      siteGroup({}, { ...pending, tableName: "Table 9" }),
    ]);
    expect(notionNewer.conflicts[0].preferred).toBe("notion");
  });

  it("keeps the website values when the website side is kept, and leaves the guest pending for the push", () => {
    const diff = run(notionRow({ name: "Guest A Edited", category: "Friends" }), undefined, {
      conflictChoices: { x1: "website" },
    });
    expect(diff.guestUpdates).toEqual([
      expect.objectContaining({
        id: "x1",
        fields: expect.objectContaining({ name: "Guest A", notionSyncPending: true, notionLastEditedAt: notionAt }),
      }),
    ]);
    expect(diff.groupUpdates).toEqual([]);
    expect(diff.notionSeen).toEqual([]);
  });

  it("takes only the chosen Notion values when the admin keeps Notion", () => {
    const diff = run(notionRow({ name: "Guest A Edited", church: false, dinner: true, category: "Friends", sort: 5 }), undefined, {
      conflictChoices: { x1: "notion" },
    });
    expect(diff.guestUpdates).toEqual([
      expect.objectContaining({
        id: "x1",
        fields: expect.objectContaining({ name: "Guest A Edited", churchInvited: false, dinnerInvited: true }),
      }),
    ]);
    expect(diff.groupUpdates).toEqual([
      expect.objectContaining({ id: "g1", groupName: "Guest A", category: "Friends" }),
    ]);
    expect(diff.groupUpdates[0]).not.toHaveProperty("sortOrder");
  });

  it("does not flag an edit Notion made before the last seen time, or before any time was stored", () => {
    expect(run(notionRow({ name: "Edited", editedAt: seenAt })).conflicts).toEqual([]);
    expect(run(notionRow({ name: "Edited" }), [siteGroup({}, { notionLastEditedAt: null })]).conflicts).toEqual([]);
  });

  it("ignores positions when the row has no Sort number", () => {
    const diff = run(notionRow({ sort: undefined }), [siteGroup({ sortOrder: 7 })]);
    expect(diff.conflicts).toEqual([]);
  });

  it("does not show these fields as conflicts before the cutover", () => {
    const diff = diffNotionSync(plan([notionRow({ name: "Guest A Edited" })]), [siteGroup()]);
    expect(diff.conflicts).toEqual([]);
  });
});

describe("+1 and kid slots changed in Notion (issue #114)", () => {
  const seenAt = "2026-11-20T09:00:00.000Z";
  const notionAt = "2026-11-21T09:00:00.000Z";
  const slot = (id, overrides = {}) =>
    existingGuest(id, {
      name: "Plus One",
      isPlusOne: true,
      slotType: "plus_one",
      churchInvited: true,
      dinnerInvited: true,
      sortOrder: 1,
      ...overrides,
    });
  const siteGroup = (slots = []) =>
    existingGroup("g1", {
      groupName: "Guest A",
      notionGroupKey: "solo:p1",
      guests: [
        existingGuest("x1", {
          name: "Guest A",
          notionPageId: "p1",
          churchInvited: true,
          dinnerInvited: true,
          notionLastEditedAt: seenAt,
          updatedAt: "2026-11-19T09:00:00+00:00",
        }),
        ...slots,
      ],
    });
  const notionRow = (overrides = {}) =>
    notionPage("p1", { name: "Guest A", church: true, dinner: true, editedAt: notionAt, ...overrides });
  const run = (page, existing, options = {}) => diffNotionSync(plan([page]), existing, { cutover: true, ...options });

  it("lists a slot count change as a conflict and leaves slots alone until Notion is chosen", () => {
    const diff = run(notionRow({ churchPlusOne: true, dinnerPlusOne: true }), [siteGroup()]);
    expect(diff.conflicts).toEqual([
      expect.objectContaining({
        preferred: "notion",
        blocked: null,
        fields: [{ field: "plusOnes", label: "+1s", notion: "Church 1, Dinner 1", website: "None" }],
      }),
    ]);
    const website = run(notionRow({ churchPlusOne: true, dinnerPlusOne: true }), [siteGroup()], { conflictChoices: { x1: "website" } });
    expect(website.guestInserts).toEqual([]);
    expect(website.guestUpdates[0].fields.notionSyncPending).toBe(true);
  });

  it("adds a slot, with the next free key, when Notion gains one", () => {
    const diff = run(notionRow({ churchPlusOne: true, dinnerPlusOne: true, churchKids: 1, dinnerKids: 1 }), [siteGroup([slot("s1", { notionPageId: "p1:plus_one:1" })])]);
    expect(diff.conflicts[0].fields).toEqual([{ field: "kids", label: "Kids", notion: "Church 1, Dinner 1", website: "None" }]);
    expect(diff.guestInserts).toEqual([
      expect.objectContaining({ groupRef: "g1", slotType: "child", notionPageId: "p1:child:1", churchInvited: true, dinnerInvited: true, sortOrder: 2 }),
    ]);
  });

  it("removes an empty slot when Notion drops it, without flagging the invite", () => {
    const diff = run(notionRow({}), [siteGroup([slot("s1", { notionPageId: "p1:plus_one:1" })])]);
    expect(diff.conflicts[0].fields).toEqual([{ field: "plusOnes", label: "+1s", notion: "None", website: "Church 1, Dinner 1" }]);
    expect(diff.guestDeletes).toEqual([expect.objectContaining({ id: "s1", flagged: false })]);
    expect(diff.flaggedCount).toBe(0);
  });

  it("blocks the removal of a named or RSVPed slot and keeps the website side", () => {
    for (const overrides of [{ customName: "Sam" }, { churchAttending: true }]) {
      const existing = [siteGroup([slot("s1", { notionPageId: "p1:plus_one:1", ...overrides })])];
      const diff = run(notionRow({}), existing, { conflictChoices: { x1: "notion" } });
      expect(diff.conflicts[0]).toMatchObject({ preferred: "website", choice: "website", blocked: expect.stringContaining("name or an RSVP") });
      expect(diff.guestDeletes).toEqual([]);
    }
  });

  it("blocks removing an unnamed slot when the invite has a website RSVP, even a decline", () => {
    // Attendance is a plain boolean, so a slot that declined looks like one that never replied.
    // The invite's own RSVP is the only record that it answered.
    const existing = [{ ...siteGroup([slot("s1", { notionPageId: "p1:plus_one:1", churchInvited: true, dinnerInvited: true })]), hasRsvp: true, rsvpSource: "site" }];
    const diff = run(notionRow({}), existing, { conflictChoices: { x1: "notion" } });
    expect(diff.conflicts[0]).toMatchObject({ preferred: "website", choice: "website", blocked: expect.stringContaining("name or an RSVP") });
    expect(diff.guestDeletes).toEqual([]);
  });

  it("still removes an unnamed slot on an invite that never replied", () => {
    const existing = [{ ...siteGroup([slot("s1", { notionPageId: "p1:plus_one:1" })]), hasRsvp: false }];
    const diff = run(notionRow({}), existing);
    expect(diff.conflicts[0].blocked).toBeNull();
    expect(diff.guestDeletes.map((guest) => guest.id)).toEqual(["s1"]);
  });

  it("removes the empty slot and keeps the named one when Notion has fewer", () => {
    const existing = [
      siteGroup([
        slot("s1", { notionPageId: "p1:plus_one:1", customName: "Sam" }),
        slot("s2", { notionPageId: "p1:plus_one:2", sortOrder: 2 }),
      ]),
    ];
    const diff = run(notionRow({ churchPlusOne: true, dinnerPlusOne: true }), existing);
    expect(diff.conflicts[0].blocked).toBeNull();
    expect(diff.guestDeletes.map((guest) => guest.id)).toEqual(["s2"]);
  });

  it("ignores the website's own slots when the counts already match", () => {
    const diff = run(notionRow({ churchPlusOne: true, dinnerPlusOne: true }), [siteGroup([slot("s1", { notionPageId: "p1:plus_one:1" })])]);
    expect(diff.conflicts).toEqual([]);
  });
});

describe("invites removed in Notion (issue #114)", () => {
  const live = notionPage("p1", { name: "Guest A" });
  const planned = plan([live]);
  const hostOf = (id, pageId) => existingGuest(`h-${id}`, { name: id, notionPageId: pageId });
  const existing = () => [
    existingGroup("g-a", { groupName: "Guest A", notionGroupKey: "solo:p1", guests: [hostOf("a", "p1")] }),
    existingGroup("g-gone", { groupName: "Guest Gone", notionGroupKey: "solo:gone", hasRsvp: true, guests: [hostOf("gone", "gone"), existingGuest("slot", { notionPageId: "gone:plus_one:1", isPlusOne: true, slotType: "plus_one" })] }),
    existingGroup("g-site", { groupName: "Website Only", guests: [existingGuest("only")] }),
  ];

  it("lists a missing page with no choice and removes nothing", () => {
    const diff = diffNotionSync(planned, existing(), { cutover: true });
    expect(diff.notionRemovals).toEqual([
      { groupId: "g-gone", groupName: "Guest Gone", pageId: "gone", guestCount: 2, hasRsvp: true, choice: null },
    ]);
    expect(diff.groupDeletes).toEqual([]);
    expect(diff.restores).toEqual([]);
    expect(diff.flaggedCount).toBe(0);
    expect(diff.notionChangedGroupIds).toEqual(["g-gone"]);
  });

  it("removes the invite on the website only when the admin chooses to, flagging an RSVP", () => {
    const diff = diffNotionSync(planned, existing(), { cutover: true, removalChoices: { "g-gone": "remove" } });
    expect(diff.groupDeletes).toEqual([{ id: "g-gone", groupName: "Guest Gone", guestCount: 2, flagged: true }]);
    expect(diff.flaggedCount).toBe(1);
    expect(diff.notionChangedGroupIds).toEqual([]);
  });

  it("queues the Notion page for restoring when the admin chooses to", () => {
    const diff = diffNotionSync(planned, existing(), { cutover: true, removalChoices: { "g-gone": "restore" } });
    expect(diff.restores).toEqual([{ groupId: "g-gone", pageId: "gone", hostGuestId: "h-gone" }]);
    expect(diff.groupDeletes).toEqual([]);
  });

  it("does not treat a skipped (not invited) Notion row as removed", () => {
    const skipped = plan([live, notionPage("gone", { name: "Guest Gone", church: false, dinner: false })]);
    expect(diffNotionSync(skipped, existing(), { cutover: true }).notionRemovals).toEqual([]);
  });

  it("is not part of a seed sync", () => {
    expect(diffNotionSync(planned, existing()).notionRemovals).toEqual([]);
  });
});


describe("Kids Names", () => {
  const seenAt = "2026-11-20T09:00:00.000Z";
  const notionAt = "2026-11-21T09:00:00.000Z";
  const kid = (number, customName, overrides = {}) =>
    existingGuest(`k${number}`, {
      name: "Child",
      isPlusOne: true,
      slotType: "child",
      churchInvited: true,
      dinnerInvited: false,
      sortOrder: number,
      notionPageId: `p1:child:${number}`,
      customName,
      ...overrides,
    });
  const siteGroup = (kids, groupOverrides = {}) =>
    existingGroup("g1", {
      groupName: "Guest A",
      notionGroupKey: "solo:p1",
      guests: [
        existingGuest("x1", { name: "Guest A", notionPageId: "p1", churchInvited: true, dinnerInvited: false, notionLastEditedAt: seenAt }),
        ...kids,
      ],
      ...groupOverrides,
    });
  const row = (kidsNames, churchKids = 2, overrides = {}) =>
    notionPage("p1", { name: "Guest A", churchKids, kidsNames, editedAt: notionAt, ...overrides });
  const run = (page, existing, options = {}) => diffNotionSync(plan([page]), existing, { cutover: true, ...options });
  const names = (diff) => Object.fromEntries(diff.guestUpdates.filter((u) => u.id !== "x1").map((u) => [u.id, u.fields.customName]));

  it("names the children of a new invite in order", () => {
    const diff = diffNotionSync(plan([row(" Millie ,  Lexi,")]), []);
    expect(diff.guestInserts.filter((guest) => guest.slotType === "child").map((guest) => guest.customName)).toEqual(["Millie", "Lexi"]);
  });

  it("reviews names typed in Notion for unnamed kids, and takes them by default", () => {
    const diff = run(row("Millie, Lexi"), [siteGroup([kid(1, null), kid(2, null)])]);
    expect(diff.conflicts[0]).toMatchObject({
      choice: "notion",
      fields: [{ field: "kidsNames", label: "Kids' names", notion: "Millie, Lexi", website: "None" }],
    });
    expect(names(diff)).toEqual({ k1: "Millie", k2: "Lexi" });
  });

  it("changes no names when the website side is kept", () => {
    const diff = run(row("Noah, Lexi"), [siteGroup([kid(1, "Millie"), kid(2, "Lexi")])], { conflictChoices: { x1: "website" } });
    expect(names(diff)).toEqual({});
    expect(diff.guestUpdates[0].fields.notionSyncPending).toBe(true);
  });

  it("keeps each child on their own slot when Notion reorders, renames or drops a name", () => {
    const existing = [siteGroup([kid(1, "Millie"), kid(2, "Lexi")])];
    expect(run(row("Lexi, Millie"), existing).conflicts).toEqual([]);
    expect(names(run(row("Lexi, Noah"), existing))).toEqual({ k1: "Noah" });
    const dropped = run(row("Lexi"), existing).guestUpdates.find((update) => update.id === "k1");
    expect(dropped.fields).toMatchObject({ customName: null, clearCustomName: true });
  });

  it("adds a child and names them together", () => {
    const diff = run(row("Millie, Lexi"), [siteGroup([kid(1, "Lexi")])]);
    expect(diff.conflicts[0].fields.map((entry) => entry.field)).toEqual(["kidsNames", "kids"]);
    expect(diff.guestInserts).toEqual([expect.objectContaining({ slotType: "child", customName: "Millie" })]);
    expect(names(diff)).toEqual({});
  });

  it("removes a child dropped from both the names and the count, unless the invite replied", () => {
    const kids = [kid(1, "Millie"), kid(2, "Lexi")];
    const diff = run(row("Lexi", 1), [siteGroup(kids)]);
    expect(diff.guestDeletes.map((guest) => guest.id)).toEqual(["k1"]);
    expect(names(diff)).toEqual({});
    const replied = run(row("Lexi", 1), [siteGroup(kids, { hasRsvp: true, rsvpSource: "site" })]);
    expect(replied.guestDeletes).toEqual([]);
    expect(replied.conflicts[0].blocked).toContain("name or an RSVP");
  });

  it("warns when there are more names than kids and does not use the extra ones", () => {
    const diff = run(row("Millie, Lexi", 1), [siteGroup([kid(1, "Millie")])]);
    expect(diff.conflicts).toEqual([]);
    expect(diff.warnings).toEqual([expect.stringContaining("more Kids Names than kids")]);
    expect(diff.warnings[0]).not.toContain("Lexi");
  });

  it("queues website names for Notion when its column is blank or missing", () => {
    const existing = [siteGroup([kid(1, "Millie"), kid(2, null)])];
    for (const blank of ["", undefined]) {
      const diff = run(row(blank), existing);
      expect(diff.conflicts).toEqual([]);
      expect(diff.plusOneNameWritebacks).toEqual(["x1"]);
    }
  });
});
