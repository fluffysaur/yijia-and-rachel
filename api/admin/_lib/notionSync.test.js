import { describe, expect, it } from "vitest";
import {
  applyNotionLocks,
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
    editedAt,
    dietary,
    notes,
  } = props;
  // The new columns are added only when given, so the default page has the old (pre-migration) shape.
  const newColumns = {
    ...(churchPlusOne === undefined ? {} : { "Church +1": { type: "checkbox", checkbox: churchPlusOne } }),
    ...(dinnerPlusOne === undefined ? {} : { "Dinner +1": { type: "checkbox", checkbox: dinnerPlusOne } }),
    ...(plusOneName === undefined
      ? {}
      : { "Plus One Name": { type: "rich_text", rich_text: plusOneName ? [{ plain_text: plusOneName }] : [] } }),
  };
  return {
    object: "page",
    id,
    ...(editedAt === undefined ? {} : { last_edited_time: editedAt }),
    properties: {
      ...newColumns,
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
      notionPage("p1", { name: " Guest A ", group: "Family A", dinner: true, churchPlusOnes: 1, dinnerKids: 2.7 }),
    );
    expect(row).toEqual({
      pageId: "p1",
      name: "Guest A",
      inviteGroup: "Family A",
      church: true,
      dinner: true,
      churchPlusOnes: 1,
      dinnerPlusOnes: 0,
      churchKids: 0,
      dinnerKids: 2,
      tableName: null,
      rsvpStatus: null,
      plusOneName: null,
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
  it("groups rows sharing Invite Group text, ignoring case and spacing", () => {
    const { groups } = plan([
      notionPage("p1", { name: "Guest A", group: "Family A" }),
      notionPage("p2", { name: "Guest B", group: "  family   a " }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].groupName).toBe("Family A");
    expect(groups[0].guests.map((guest) => guest.name)).toEqual(["Guest A", "Guest B"]);
  });

  it("makes a solo group named after the guest when Invite Group is blank", () => {
    const { groups } = plan([notionPage("p1", { name: "Guest A" }), notionPage("p2", { name: "Guest B" })]);
    expect(groups.map((group) => [group.key, group.groupName])).toEqual([
      ["solo:p1", "Guest A"],
      ["solo:p2", "Guest B"],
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

  it("creates per-event +1 and kid slots after the named guests", () => {
    const { groups } = plan([
      notionPage("p1", {
        name: "Guest A",
        group: "Family A",
        dinner: true,
        churchPlusOnes: 1,
        dinnerPlusOnes: 1,
        churchKids: 2,
        dinnerKids: 0,
      }),
      notionPage("p2", { name: "Guest B", group: "Family A", dinner: true }),
    ]);
    const guests = groups[0].guests;
    expect(guests.map((guest) => [guest.key, guest.slotType, guest.churchInvited, guest.dinnerInvited])).toEqual([
      ["p1", "guest", true, true],
      ["p2", "guest", true, true],
      ["p1:plus_one:1", "plus_one", true, true],
      ["p1:child:1", "child", true, false],
      ["p1:child:2", "child", true, false],
    ]);
    expect(guests.map((guest) => guest.sortOrder)).toEqual([0, 1, 2, 3, 4]);
    expect(guests[2]).toMatchObject({ name: "Plus One", isPlusOne: true });
    expect(guests[3]).toMatchObject({ name: "Child", isPlusOne: true });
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

  it("warns about near-duplicate Invite Group names", () => {
    const { warnings } = plan([
      notionPage("p1", { name: "Guest A", group: "Family Alpha" }),
      notionPage("p2", { name: "Guest B", group: "Family Alhpa" }),
      notionPage("p3", { name: "Guest C", group: "Friends Beta" }),
    ]);
    expect(warnings).toEqual([expect.stringContaining('"Family Alpha" and "Family Alhpa"')]);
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
    const planned = plan([notionPage("p1", { name: "Guest A", group: "Family A" })]);
    const diff = diffNotionSync(planned, []);
    expect(diff.groupCreates).toEqual([{ ref: "new:group:family a", groupName: "Family A", notionGroupKey: "group:family a" }]);
    expect(diff.guestInserts).toEqual([
      expect.objectContaining({ groupRef: "new:group:family a", name: "Guest A", notionPageId: "p1" }),
    ]);
    expect(diff.flaggedCount).toBe(0);
  });

  it("is a no-op when everything already matches by Notion keys", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", group: "Family A" })]);
    const existing = [
      existingGroup("g1", {
        groupName: "Family A",
        notionGroupKey: "group:family a",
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
    const planned = plan([notionPage("p1", { name: "Guest A", group: "Family A", churchPlusOnes: 1 })]);
    const existing = [
      existingGroup("g1", {
        groupName: "family a",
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
      expect.objectContaining({ id: "g1", groupName: "Family A", notionGroupKey: "group:family a" }),
    ]);
    expect(diff.guestUpdates.map((update) => [update.id, update.fields.notionPageId])).toEqual([
      ["x1", "p1"],
      ["x2", "p1:plus_one:1"],
    ]);
    expect(diff.guestDeletes).toEqual([]);
    expect(diff.flaggedCount).toBe(0);
  });

  it("falls back to guest-name overlap when group names differ on first sync", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", group: "Family A" })]);
    const existing = [
      existingGroup("g1", { groupName: "Old Name", guests: [existingGuest("x1", { name: "Guest A" })] }),
    ];
    const diff = diffNotionSync(planned, existing);
    expect(diff.groupUpdates[0]).toMatchObject({ id: "g1", groupName: "Family A" });
    expect(diff.groupUpdates[0].changes).toContain('name "Old Name" → "Family A"');
  });

  it("reports invite changes on linked guests", () => {
    const planned = plan([notionPage("p1", { name: "Guest A2", group: "Family A", dinner: true })]);
    const existing = [
      existingGroup("g1", {
        groupName: "Family A",
        notionGroupKey: "group:family a",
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
      notionPage("p1", { name: "Guest A", group: "Family A", table: "Table 5" }),
      notionPage("p2", { name: "Guest B", group: "Family A", table: "Table 1" }),
    ]);
    const existing = [
      existingGroup("g1", {
        groupName: "Family A",
        notionGroupKey: "group:family a",
        guests: [
          existingGuest("x1", { name: "Guest A", notionPageId: "p1", tableName: "Table 4" }),
          existingGuest("x2", { name: "Guest B", notionPageId: "p2", tableName: "Table 1", sortOrder: 1 }),
        ],
      }),
    ];
    const diff = diffNotionSync(planned, existing);
    expect(diff.guestUpdates.map((update) => [update.id, update.changes, update.fields.tableName])).toEqual([
      ["x1", ['table "Table 4" → "Table 5"'], "Table 5"],
    ]);
  });

  it("keeps a pending website table edit for the host row and its slots", () => {
    const planned = plan([
      notionPage("p1", { name: "Guest A", group: "Family A", dinner: true, dinnerPlusOnes: 1, table: "Table 1" }),
    ]);
    const existing = [
      existingGroup("g1", {
        groupName: "Family A",
        notionGroupKey: "group:family a",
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
    const planned = plan([notionPage("p1", { name: "Guest A", group: "Family A" })]);
    const existing = [
      existingGroup("g1", {
        groupName: "Family A",
        notionGroupKey: "group:family a",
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
      expect.objectContaining({ id: "x2", name: "Guest Gone", groupName: "Family A", flagged: true }),
    ]);
    expect(diff.groupDeletes).toEqual([
      expect.objectContaining({ id: "g2", groupName: "Website Only", guestCount: 1, flagged: true }),
      expect.objectContaining({ id: "g3", groupName: "Website Only 2", flagged: false }),
    ]);
    expect(diff.flaggedCount).toBe(2);
  });

  it("moves a linked guest to another group instead of deleting and re-adding", () => {
    const planned = plan([
      notionPage("p1", { name: "Guest A", group: "Family A" }),
      notionPage("p2", { name: "Guest B", group: "Family B" }),
    ]);
    const existing = [
      existingGroup("g1", {
        groupName: "Family A",
        notionGroupKey: "group:family a",
        hasRsvp: true,
        guests: [
          existingGuest("x1", { name: "Guest A", notionPageId: "p1" }),
          existingGuest("x2", { name: "Guest B", notionPageId: "p2", sortOrder: 1 }),
        ],
      }),
    ];
    const diff = diffNotionSync(planned, existing);
    expect(diff.guestDeletes).toEqual([]);
    expect(diff.guestUpdates).toEqual([
      expect.objectContaining({
        id: "x2",
        groupRef: "new:group:family b",
        movedFrom: "Family A",
        flagged: true,
      }),
    ]);
    expect(diff.guestUpdates[0].changes).toContain('moved from "Family A"');
  });
});

describe("applyNotionLocks", () => {
  const dbGroup = { group_name: "Family A", notion_group_key: "group:family a" };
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

  it("passes edits through untouched for groups not linked to Notion", () => {
    const incoming = { groupName: "Edited", guests: [{ id: null, name: "New" }] };
    expect(applyNotionLocks({ ...dbGroup, notion_group_key: null }, dbGuests, incoming)).toBe(incoming);
  });

  it("keeps Notion-owned fields and guest list for linked groups", () => {
    const result = applyNotionLocks(dbGroup, dbGuests, {
      groupName: "Edited",
      guests: [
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
        { id: null, name: "Extra" },
      ],
    });
    expect(result.groupName).toBe("Family A");
    expect(result.guests).toEqual([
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

  it("restores linked guests that the edit tried to remove", () => {
    const result = applyNotionLocks(dbGroup, dbGuests, { groupName: "Family A", guests: [] });
    expect(result.guests).toEqual([expect.objectContaining({ id: "x1", name: "Guest A" })]);
  });
});

describe("Notion RSVP pull", () => {
  const linkedGroup = (overrides = {}, guestOverrides = {}) =>
    existingGroup("g1", {
      groupName: "Family A",
      notionGroupKey: "group:family a",
      guests: [existingGuest("x1", { name: "Guest A", notionPageId: "p1", dinnerInvited: true, ...guestOverrides })],
      ...overrides,
    });

  it("maps reply statuses and ignores non-replies", () => {
    expect(notionReply("Not Attending")).toEqual({ church: false, dinner: false });
    expect(notionReply("Church Only")).toEqual({ church: true, dinner: false });
    expect(notionReply("Sent")).toBeNull();
    expect(notionReply("Not Sent")).toBeNull();
    expect(notionReply("RSVPed")).toBeNull();
    expect(notionReply(null)).toBeNull();
  });

  it("records a Not Attending reply and an RSVP for a group with no website RSVP", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", group: "Family A", dinner: true, rsvp: "Not Attending" })]);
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
    expect(diff.rsvpCreates).toEqual([{ groupRef: "g1", groupName: "Family A", responderName: "Guest A" }]);
    expect(diff.invitedUpdates).toEqual([{ groupRef: "g1", groupName: "Family A" }]);
  });

  it("limits attendance to invited events and passes the host reply to +1 slots", () => {
    const planned = plan([
      notionPage("p1", { name: "Guest A", group: "Family A", church: true, dinner: false, churchPlusOnes: 1, rsvp: "Attending Both" }),
    ]);
    const diff = diffNotionSync(planned, []);
    expect(diff.guestInserts.map((guest) => guest.rsvp)).toEqual([
      { notionRsvpStatus: "Attending Both", churchAttending: true, dinnerAttending: false },
      { notionRsvpStatus: "Attending Both", churchAttending: true, dinnerAttending: false },
    ]);
    expect(diff.rsvpCreates).toHaveLength(1);
  });

  it("never overrides a website RSVP", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", group: "Family A", dinner: true, rsvp: "Not Attending" })]);
    const diff = diffNotionSync(planned, [
      linkedGroup({ hasRsvp: true, rsvpSource: "site", invitedAt: "2026-11-01T00:00:00Z" }, { churchAttending: true }),
    ]);
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.rsvpCreates).toEqual([]);
    expect(diff.rsvpDeletes).toEqual([]);
    expect(diff.invitedUpdates).toEqual([]);
  });

  it("records partial replies on guests without creating an RSVP", () => {
    const planned = plan([
      notionPage("p1", { name: "Guest A", group: "Family A", rsvp: "Not Attending" }),
      notionPage("p2", { name: "Guest B", group: "Family A", rsvp: "Sent" }),
    ]);
    const diff = diffNotionSync(planned, []);
    expect(diff.guestInserts.map((guest) => guest.rsvp?.notionRsvpStatus ?? null)).toEqual(["Not Attending", null]);
    expect(diff.rsvpCreates).toEqual([]);
  });

  it("clears a Notion-sourced reply when Notion goes back to Sent", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", group: "Family A", dinner: true, rsvp: "Sent" })]);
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
    expect(diff.rsvpDeletes).toEqual([{ groupId: "g1", groupName: "Family A" }]);
  });

  it("leaves website-set attendance alone when Notion has no reply", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", group: "Family A", dinner: true, rsvp: "Not Sent" })]);
    const diff = diffNotionSync(planned, [linkedGroup({}, { churchAttending: true })]);
    expect(diff.guestUpdates).toEqual([]);
    expect(diff.invitedUpdates).toEqual([]);
  });

  it("is a no-op once a Notion reply is already applied", () => {
    const planned = plan([notionPage("p1", { name: "Guest A", group: "Family A", dinner: true, rsvp: "Dinner Only" })]);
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
    existingGroup("g1", { groupName: "Family A", notionGroupKey: "group:family a", guests, ...overrides });
  const page = (overrides = {}) =>
    notionPage("p1", {
      name: "Guest A",
      group: "Family A",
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
        groupName: "Family A",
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
