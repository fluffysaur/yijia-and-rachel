import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { act, render as rtlRender, screen, fireEvent, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { InviteGroupsSection } from "./InviteGroupsSection";
import type { AdminInviteRow } from "../types";

// The pagination tests below shrink the page size so they render a handful of
// rows instead of 50 per page; under full-suite load the 50-row renders took
// seconds. Everything else keeps the real page size of 50.
const pageSizeOverride = vi.hoisted(() => ({ value: null as number | null }));

vi.mock("../../../lib/pagination", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../lib/pagination")>();
  return {
    ...actual,
    get ADMIN_PAGE_SIZE() {
      return pageSizeOverride.value ?? actual.ADMIN_PAGE_SIZE;
    },
  };
});

function render(ui: ReactElement) {
  return rtlRender(ui, { wrapper: MemoryRouter });
}

const mockInvitePassword = ["mock", "test", "invite", "pass"].join("-");

const mockRows: AdminInviteRow[] = [
  {
    id: "invite-1",
    groupName: "Alice Tan",
    notes: "",
    invitedAt: "2026-09-01T00:00:00.000Z",
    invitePassword: mockInvitePassword,
    guests: [
      {
        id: "guest-alice",
        sortOrder: 0,
        name: "Alice Tan",
        isPlusOne: false,
        customName: null,
        churchInvited: true,
        dinnerInvited: true,
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Standard (Chinese Banquet)",
        dietaryPreference: "No seafood",
        remarks: "",
        churchCheckedIn: true,
        dinnerCheckedIn: false,
      },
      {
        id: "guest-bob",
        sortOrder: 1,
        name: "Plus One",
        isPlusOne: true,
        customName: "Bob Tan",
        churchInvited: true,
        dinnerInvited: true,
        churchAttending: true,
        dinnerAttending: true,
        dinnerMeal: "Vegetarian",
        dietaryPreference: "",
        remarks: "",
        churchCheckedIn: false,
        dinnerCheckedIn: false,
      },
    ],
    rsvp: {
      id: "rsvp-1",
      inviteGroupId: "invite-1",
      responderName: "Alice Tan",
      generalNotes: "Looking forward!",
      lockedForGuestEdit: false,
      submittedAt: "2026-09-01T10:00:00.000Z",
      updatedAt: "2026-09-01T10:00:00.000Z",
    },
  },
];

describe("InviteGroupsSection", () => {
  it("links the more menu to the template editor", () => {
    render(
      <InviteGroupsSection
        rows={mockRows}
        filter=""
        onFilterChange={vi.fn()}
        onSyncNotion={vi.fn()}
        onRefresh={vi.fn()}
        loading={false}
        refreshing={false}
        onExport={vi.fn()}
        onToggleCheckIn={vi.fn()}
        onInviteMessage={vi.fn()}
        onEditRsvp={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "More invite actions" }));
    expect(screen.getByRole("menuitem", { name: "Edit templates" })).toHaveAttribute(
      "href",
      "/admin?tab=settings#invite-message-settings",
    );
  });

  it("counts waiting invites on Update Notion in the more menu", () => {
    const onUpdateNotion = vi.fn();
    render(
      <InviteGroupsSection
        rows={[{ ...mockRows[0], notionSyncPending: true }]}
        filter=""
        onFilterChange={vi.fn()}
        onSyncNotion={vi.fn()}
        onRefresh={vi.fn()}
        loading={false}
        refreshing={false}
        onExport={vi.fn()}
        onToggleCheckIn={vi.fn()}
        onInviteMessage={vi.fn()}
        onEditRsvp={vi.fn()}
        onUpdateNotion={onUpdateNotion}
      />,
    );
    const table = screen.getByRole("table", { name: "Invites table" });
    expect(within(table).getByRole("img", { name: "Not in Notion yet" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "More invite actions" }));
    expect(screen.getByLabelText("1 invite not in Notion yet")).toHaveTextContent("1 to send");
    fireEvent.click(screen.getByRole("menuitem", { name: /^Update Notion/ }));
    expect(onUpdateNotion).toHaveBeenCalledTimes(1);
  });

  it("marks invites Notion changed and shows their count on Review Notion edits", () => {
    const rows = [{ ...mockRows[0], notionChanged: true, notionSyncPending: true }, ...mockRows.slice(1)];
    render(
      <InviteGroupsSection
        rows={rows}
        filter=""
        onFilterChange={vi.fn()}
        onSyncNotion={vi.fn()}
        onRefresh={vi.fn()}
        loading={false}
        refreshing={false}
        onExport={vi.fn()}
        onToggleCheckIn={vi.fn()}
        onInviteMessage={vi.fn()}
        onEditRsvp={vi.fn()}
        onUpdateNotion={vi.fn()}
      />,
    );
    const table = screen.getByRole("table", { name: "Invites table" });
    expect(within(table).getByRole("img", { name: "Changed in Notion" })).toBeInTheDocument();
    expect(within(table).queryByRole("img", { name: "Not in Notion yet" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "More invite actions" }));
    expect(screen.getByLabelText("1 invite changed in Notion")).toHaveTextContent("1");
  });

  it("renders check-in checkboxes, +1 badge, live check-in chip, and no visible Actions header in Church view", () => {
    const handleToggleCheckIn = vi.fn();

    render(
      <InviteGroupsSection
        rows={mockRows}
        filter=""
        onFilterChange={vi.fn()}
        onSyncNotion={vi.fn()}
        onRefresh={vi.fn()}
        loading={false}
        refreshing={false}
        onExport={vi.fn()}
        onToggleCheckIn={handleToggleCheckIn}
        onInviteMessage={vi.fn()}
        onEditRsvp={vi.fn()}
      />,
    );

    const churchTab = screen.getByRole("button", { name: /church/i });
    fireEvent.click(churchTab);

    const table = screen.getByRole("table");
    expect(within(table).getByRole("columnheader", { name: /check-in/i })).toBeDefined();
    expect(screen.getByText("1 of 2 checked in")).toBeDefined();
    expect(within(table).getByText("+1")).toBeDefined();

    const aliceCheckbox = within(table).getByRole("checkbox", { name: "Check in Alice Tan" });
    const bobCheckbox = within(table).getByRole("checkbox", { name: "Check in Bob Tan" });
    expect(aliceCheckbox.getAttribute("aria-checked")).toBe("true");
    expect(bobCheckbox.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(bobCheckbox);
    expect(handleToggleCheckIn).toHaveBeenCalledWith(mockRows[0], "ceremony", "guest-bob");

    const actionsHeader = within(table).getByText("Actions");
    expect(actionsHeader.classList.contains("sr-only")).toBe(true);
  });

  it("handles entering and exiting fullscreen mode", () => {
    render(
      <InviteGroupsSection
        rows={mockRows}
        filter=""
        onFilterChange={vi.fn()}
        onSyncNotion={vi.fn()}
        onRefresh={vi.fn()}
        loading={false}
        refreshing={false}
        onExport={vi.fn()}
        onToggleCheckIn={vi.fn()}
        onInviteMessage={vi.fn()}
        onEditRsvp={vi.fn()}
      />,
    );

    const fullscreenButton = screen.getByRole("button", { name: /fullscreen table/i });
    expect(fullscreenButton).toBeDefined();

    fireEvent.click(fullscreenButton);

    const exitButton = screen.getByRole("button", { name: /exit fullscreen/i });
    expect(exitButton).toBeDefined();
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("button", { name: /fullscreen table/i })).toBeDefined();
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.body.style.overflow).toBe("");
  });

  it("offers Notion sync as the only way to change the guest list, and names invites after their guests", () => {
    const handleSync = vi.fn();
    render(
      <InviteGroupsSection
        rows={mockRows}
        filter=""
        onFilterChange={vi.fn()}
        onSyncNotion={handleSync}
        onRefresh={vi.fn()}
        loading={false}
        refreshing={false}
        onExport={vi.fn()}
        onToggleCheckIn={vi.fn()}
        onInviteMessage={vi.fn()}
        onEditRsvp={vi.fn()}
      />,
    );
    const table = screen.getByRole("table");
    expect(screen.queryByRole("button", { name: /add invite/i })).toBeNull();
    expect(screen.getByRole("heading", { name: "Invites" })).toBeDefined();
    expect(within(table).getByText("Alice Tan & Bob Tan")).toBeDefined();

    fireEvent.click(within(table).getByRole("button", { name: "Actions for Alice Tan & Bob Tan" }));
    const editButtons = screen.getAllByRole("button", { name: "Edit" });
    expect(editButtons.length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "More invite actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Review Notion edits" }));
    expect(handleSync).toHaveBeenCalledTimes(1);
  });

  it("renders stacked mobile cards with actions and tap targets across views", () => {
    const handleInviteMessage = vi.fn();
    const handleEditRsvp = vi.fn();
    const handleToggleCheckIn = vi.fn();

    const pendingRow: AdminInviteRow = {
      ...mockRows[0],
      id: "invite-pending",
      groupName: "Claire Lim",
      invitedAt: null,
      guests: [
        {
          ...mockRows[0].guests[0],
          id: "guest-claire",
          name: "Claire Lim",
          churchCheckedIn: false,
          dinnerCheckedIn: false,
        },
      ],
      rsvp: null,
    };

    render(
      <InviteGroupsSection
        rows={[mockRows[0], pendingRow]}
        filter=""
        onFilterChange={vi.fn()}
        onSyncNotion={vi.fn()}
        onRefresh={vi.fn()}
        loading={false}
        refreshing={false}
        onExport={vi.fn()}
        onToggleCheckIn={handleToggleCheckIn}
        onInviteMessage={handleInviteMessage}
        onEditRsvp={handleEditRsvp}
      />,
    );

    const mobileMasterList = screen.getByRole("list", { name: "Invites list" });
    expect(screen.getByTestId("invite-list-scroller").className).toContain("lg:hidden");
    expect(screen.getByRole("table", { name: "Invites table" }).parentElement?.className).toContain("hidden");
    expect(screen.getByRole("table", { name: "Invites table" }).parentElement?.className).toContain("lg:block");

    const cards = within(mobileMasterList).getAllByRole("listitem");
    expect(cards).toHaveLength(2);

    const firstCard = cards[0];
    expect(within(firstCard).getByText("Alice Tan & Bob Tan")).toBeInTheDocument();
    expect(within(firstCard).getByRole("img", { name: "Replied" })).toBeInTheDocument();

    const rowBtn = within(firstCard).getByRole("button", { name: "Open Alice Tan & Bob Tan" });
    expect(rowBtn.className).toContain("min-h-11");
    expect(within(firstCard).queryByRole("button", { name: /Invite message for/ })).toBeNull();

    fireEvent.click(rowBtn);
    const sheet = screen.getByRole("dialog", { name: "Alice Tan & Bob Tan" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Edit invite and guests" }));
    expect(handleEditRsvp).toHaveBeenCalledWith(mockRows[0]);

    fireEvent.click(within(mobileMasterList).getByRole("button", { name: "Open Claire Lim" }));
    fireEvent.click(screen.getByRole("button", { name: "Send invite message" }));
    expect(handleInviteMessage).toHaveBeenCalledWith(pendingRow);

    // Switch to Dinner view and verify check-in toggle and meal/dietary details on mobile cards
    fireEvent.click(screen.getByRole("button", { name: /dinner/i }));
    const mobileDinnerList = screen.getByRole("list", { name: "Dinner attendees list" });
    const dinnerCards = within(mobileDinnerList).getAllByRole("listitem");
    expect(dinnerCards).toHaveLength(2);
    expect(within(dinnerCards[0]).getByText("Standard (Chinese Banquet)")).toBeInTheDocument();
    expect(within(dinnerCards[0]).getByText("No seafood")).toBeInTheDocument();

    const aliceMobileCheck = within(dinnerCards[0]).getByRole("checkbox", { name: "Check in Alice Tan" });
    expect(aliceMobileCheck.className).toContain("size-11");
    fireEvent.click(aliceMobileCheck);
    expect(handleToggleCheckIn).toHaveBeenCalledWith(mockRows[0], "dinner", "guest-alice");
  });

  it("badges invites with a name fix and lets the sheet accept or dismiss it", async () => {
    const withFix: AdminInviteRow = {
      ...mockRows[0],
      guests: [{ ...mockRows[0].guests[0], suggestedName: "Alice Mei Tan" }, ...mockRows[0].guests.slice(1)],
    };
    const onResolveNameFix = vi.fn().mockResolvedValue(undefined);
    render(
      <InviteGroupsSection
        rows={[withFix, { ...mockRows[0], id: "invite-plain", groupName: "Zed Plain", guests: [{ ...mockRows[0].guests[0], id: "guest-zed", name: "Zed Plain" }] }]}
        filter=""
        onFilterChange={vi.fn()}
        onSyncNotion={vi.fn()}
        onRefresh={vi.fn()}
        loading={false}
        refreshing={false}
        onExport={vi.fn()}
        onToggleCheckIn={vi.fn()}
        onInviteMessage={vi.fn()}
        onEditRsvp={vi.fn()}
        onResolveNameFix={onResolveNameFix}
      />,
    );

    const list = screen.getByRole("list", { name: "Invites list" });
    expect(within(list).getAllByText("Name fix")).toHaveLength(1);
    fireEvent.click(within(list).getByRole("button", { name: /^Open Alice Tan/ }));
    const sheet = screen.getByRole("dialog");
    fireEvent.click(within(within(sheet).getByRole("group", { name: "Name fix for Alice Tan" })).getByRole("button", { name: "Accept" }));
    await vi.waitFor(() =>
      expect(onResolveNameFix).toHaveBeenCalledWith(withFix, withFix.guests[0], { type: "accept", name: "Alice Mei Tan" }),
    );
  });

  it("renders mobile empty-state message outside the desktop-only table when no records match", () => {
    render(
      <InviteGroupsSection
        rows={mockRows}
        filter="nonexistent-guest-xyz"
        onFilterChange={vi.fn()}
        onSyncNotion={vi.fn()}
        onRefresh={vi.fn()}
        loading={false}
        refreshing={false}
        onExport={vi.fn()}
        onToggleCheckIn={vi.fn()}
        onInviteMessage={vi.fn()}
        onEditRsvp={vi.fn()}
      />,
    );

    const table = screen.getByRole("table");
    expect(within(table).getByText("No invites match")).toBeInTheDocument();

    const emptyStates = screen.getAllByText("No invites match");
    expect(emptyStates).toHaveLength(2);
    const mobileEmptyState = emptyStates.find((el) => !table.contains(el));
    expect(mobileEmptyState).toBeDefined();
    expect(mobileEmptyState?.closest(".lg\\:hidden")).not.toBeNull();
  });
});

describe("InviteGroupsSection pagination", () => {
  beforeEach(() => {
    pageSizeOverride.value = 5;
  });
  afterEach(() => {
    pageSizeOverride.value = null;
  });

  const manyRows: AdminInviteRow[] = Array.from({ length: 12 }, (_, index) => ({
    ...mockRows[0],
    id: `invite-${index}`,
    groupName: `Family ${String(index).padStart(3, "0")}`,
    guests: [
      {
        ...mockRows[0].guests[0],
        id: `guest-${index}`,
        name: `Guest ${String(index).padStart(3, "0")}`,
        churchCheckedIn: index < 3,
      },
    ],
    rsvp: mockRows[0].rsvp ? { ...mockRows[0].rsvp, id: `rsvp-${index}`, inviteGroupId: `invite-${index}` } : null,
  }));

  const baseProps = {
    onSyncNotion: vi.fn(),
    onRefresh: vi.fn(),
    loading: false,
    refreshing: false,
    onExport: vi.fn(),
    onToggleCheckIn: vi.fn(),
    onInviteMessage: vi.fn(),
    onEditRsvp: vi.fn(),
  };

  function Harness() {
    const [filter, setFilter] = useState("");
    return <InviteGroupsSection rows={manyRows} filter={filter} onFilterChange={setFilter} {...baseProps} />;
  }

  it("renders 5 master rows per page and navigates with Next", () => {
    render(<Harness />);
    const table = screen.getByRole("table", { name: "Invites table" });
    expect(table.querySelectorAll("[data-invite-row]")).toHaveLength(5);
    expect(screen.getByText("Showing 1–5 of 12")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Showing 6–10 of 12")).toBeDefined();
    expect(within(table).getByText("Family 005")).toBeDefined();
    expect(within(table).queryByText("Family 000")).toBeNull();
  });

  it("keeps summary counts over all rows when paging", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /church/i }));
    const table = screen.getByRole("table");
    expect(screen.getByText("3 of 12 checked in")).toBeDefined();
    expect(within(table).getAllByRole("checkbox")).toHaveLength(5);

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("3 of 12 checked in")).toBeDefined();
    expect(screen.getByText("Showing 6–10 of 12")).toBeDefined();
  });

  it("resets the page on search or view change", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Showing 6–10 of 12")).toBeDefined();

    fireEvent.change(screen.getByPlaceholderText(/filter by name/i), { target: { value: "Guest 00" } });
    expect(screen.getByText("Showing 1–5 of 10")).toBeDefined();

    fireEvent.change(screen.getByPlaceholderText(/filter by name/i), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    fireEvent.click(screen.getByRole("button", { name: /dinner/i }));
    expect(screen.getByText("Showing 1–5 of 12")).toBeDefined();
  });
});

describe("InviteGroupsSection mobile bar", () => {
  const baseProps = {
    onSyncNotion: vi.fn(),
    onRefresh: vi.fn(),
    loading: false,
    refreshing: false,
    onExport: vi.fn(),
    onToggleCheckIn: vi.fn(),
    onInviteMessage: vi.fn(),
    onEditRsvp: vi.fn(),
  };

  function Harness() {
    const [filter, setFilter] = useState("");
    return <InviteGroupsSection {...baseProps} rows={mockRows} filter={filter} onFilterChange={setFilter} />;
  }

  it("shows the number of active filters on the filter button", () => {
    render(<Harness />);
    expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter RSVP status"), { target: { value: "pending" } });
    fireEvent.change(screen.getByLabelText("Filter dietary preference"), { target: { value: "present" } });

    const button = screen.getByRole("button", { name: "Filters, 2 active" });
    expect(within(button).getByTestId("active-filter-count")).toHaveTextContent("2");
  });

  it("clears the selects and search from the empty state", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Filter RSVP status"), { target: { value: "pending" } });
    fireEvent.change(screen.getByLabelText("Filter invites"), { target: { value: "nonexistent-guest-xyz" } });
    expect(screen.getAllByText("No invites match").length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[0]);

    expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument();
    expect(screen.getByLabelText("Filter invites")).toHaveValue("");
    expect(screen.getByLabelText("Filter RSVP status")).toHaveValue("all");
    expect(screen.queryByText("No invites match")).toBeNull();
  });

  it("opens the more menu with Review Notion edits, closes on Escape and returns focus", () => {
    const onSyncNotion = vi.fn();
    render(<InviteGroupsSection {...baseProps} onSyncNotion={onSyncNotion} rows={mockRows} filter="" onFilterChange={vi.fn()} />);

    const trigger = screen.getByRole("button", { name: "More actions" });
    fireEvent.click(trigger);
    const items = screen.getAllByRole("menuitem").map((item) => item.textContent);
    expect(items).toEqual(["Review Notion edits", "Refresh", "Fullscreen", "Export CSV", "Edit templates"]);
    expect(screen.getByRole("menuitem", { name: "Review Notion edits" })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: "Review Notion edits" }));
    expect(onSyncNotion).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("InviteGroupsSection phone fullscreen", () => {
  const baseProps = {
    onSyncNotion: vi.fn(),
    onRefresh: vi.fn(),
    loading: false,
    refreshing: false,
    onExport: vi.fn(),
    onToggleCheckIn: vi.fn(),
    onInviteMessage: vi.fn(),
    onEditRsvp: vi.fn(),
  };

  let fullscreenElement: Element | null = null;

  function Harness() {
    const [filter, setFilter] = useState("");
    return <InviteGroupsSection {...baseProps} rows={mockRows} filter={filter} onFilterChange={setFilter} />;
  }

  function stubFullscreenApi() {
    const request = vi.fn(() => {
      fullscreenElement = document.body;
      return Promise.resolve();
    });
    const exit = vi.fn(() => {
      fullscreenElement = null;
      return Promise.resolve();
    });
    Object.defineProperty(Element.prototype, "requestFullscreen", { configurable: true, writable: true, value: request });
    Object.defineProperty(document, "exitFullscreen", { configurable: true, writable: true, value: exit });
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreenElement });
    return { request, exit };
  }

  function stubMatchMedia(matches: (query: string) => boolean) {
    window.matchMedia = ((query: string) => ({
      matches: matches(query),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  }

  afterEach(() => {
    fullscreenElement = null;
    Reflect.deleteProperty(Element.prototype, "requestFullscreen");
    Reflect.deleteProperty(document, "exitFullscreen");
    Reflect.deleteProperty(document, "fullscreenElement");
    Reflect.deleteProperty(window, "matchMedia");
  });

  it("requests browser fullscreen and follows a native exit", () => {
    const { request } = stubFullscreenApi();
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: /fullscreen table/i }));
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("fullscreen-bar")).toBeInTheDocument();

    act(() => {
      fullscreenElement = null;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(screen.queryByTestId("fullscreen-bar")).toBeNull();
    expect(screen.getByRole("button", { name: /fullscreen table/i })).toBeInTheDocument();
  });

  it("falls back to the CSS layout when the Fullscreen API is rejected or missing", async () => {
    const { request } = stubFullscreenApi();
    request.mockImplementation(() => Promise.reject(new Error("denied")));
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /fullscreen table/i }));
    await act(async () => {});
    expect(screen.getByTestId("fullscreen-bar")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /exit fullscreen/i }));
    Reflect.deleteProperty(Element.prototype, "requestFullscreen");
    fireEvent.click(screen.getByRole("button", { name: /fullscreen table/i }));
    expect(screen.getByTestId("fullscreen-bar")).toBeInTheDocument();
  });

  it("swaps the title and count line for a slim bar with icon-only tabs that keep accessible names", () => {
    render(<Harness />);
    expect(screen.getByRole("heading", { name: "Invites" })).toBeInTheDocument();
    expect(screen.queryByTestId("fullscreen-bar")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /fullscreen table/i }));

    expect(screen.queryByRole("link", { name: "Edit templates" })).toBeNull();
    expect(screen.getAllByRole("heading", { name: "Invites" })).toHaveLength(1);
    expect(within(screen.getByTestId("fullscreen-bar")).getByRole("heading", { name: "Invites" })).toBeInTheDocument();
    expect(screen.getByText("1 invites")).toBeInTheDocument();

    for (const name of ["Master", "Church", "Dinner"]) {
      const tab = screen.getByRole("button", { name });
      expect(tab).toHaveAttribute("title", name);
      expect(tab.textContent).toBe("");
    }
    expect(screen.getByRole("button", { name: "Search invites" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "More actions" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Exit fullscreen (Esc)" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Church" }));
    expect(screen.getByRole("button", { name: "Church" })).toHaveAttribute("aria-pressed", "true");
  });

  it("expands search into an input and keeps the more menu order", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /fullscreen table/i }));

    fireEvent.click(screen.getByRole("button", { name: "Search invites" }));
    const input = screen.getByLabelText("Filter invites");
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: "alice" } });
    expect(input).toHaveValue("alice");

    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(screen.queryByLabelText("Filter invites")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Review Notion edits",
      "Refresh",
      "Exit fullscreen",
      "Export CSV",
      "Edit templates",
    ]);
  });

  it("hides the bar while scrolling down and keeps it while the more menu is open", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /fullscreen table/i }));
    const bar = screen.getByTestId("fullscreen-bar");
    const scroller = screen.getByTestId("invite-list-scroller");

    act(() => {
      scroller.scrollTop = 120;
      scroller.dispatchEvent(new Event("scroll"));
    });
    expect(bar).toHaveAttribute("data-hidden", "true");
    expect(bar.className).toContain("-translate-y-full");

    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    expect(bar).toHaveAttribute("data-hidden", "false");
  });

  it("drops the slide transition when the visitor prefers reduced motion", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /fullscreen table/i }));
    expect(screen.getByTestId("fullscreen-bar").className).toContain("transition-transform");
    fireEvent.click(screen.getByRole("button", { name: "Exit fullscreen (Esc)" }));

    stubMatchMedia((query) => query.includes("prefers-reduced-motion"));
    fireEvent.click(screen.getByRole("button", { name: /fullscreen table/i }));
    expect(screen.getByTestId("fullscreen-bar").className).not.toContain("transition-transform");
  });

  it("keeps the desktop fullscreen layout from lg up", () => {
    const { request } = stubFullscreenApi();
    stubMatchMedia((query) => query.includes("min-width"));
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: /fullscreen table/i }));
    expect(screen.queryByTestId("fullscreen-bar")).toBeNull();
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Invites" })).toBeInTheDocument();
  });

  it("shows the compact pager in fullscreen", () => {
    const many = Array.from({ length: 60 }, (_, index) => ({ ...mockRows[0], id: `invite-${index}` }));
    render(<InviteGroupsSection {...baseProps} rows={many} filter="" onFilterChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /fullscreen table/i }));
    expect(screen.getByText("1–50 of 60")).toBeInTheDocument();
    expect(screen.queryByText(/Showing/)).toBeNull();
  });
});

describe("InviteGroupsSection desktop header", () => {
  const baseProps = {
    filter: "",
    onFilterChange: vi.fn(),
    onSyncNotion: vi.fn(),
    onUpdateNotion: vi.fn(),
    onRefresh: vi.fn(),
    loading: false,
    refreshing: false,
    onExport: vi.fn(),
    onToggleCheckIn: vi.fn(),
    onInviteMessage: vi.fn(),
    onEditRsvp: vi.fn(),
    onMarkInvited: vi.fn(),
    onClearInvited: vi.fn(),
  };
  const notInvited = { ...mockRows[0], id: "invite-new", invitedAt: null, rsvp: null };
  const desktopTrigger = () => screen.getByRole("button", { name: "More invite actions" });

  it("puts Send with its count, the Fullscreen icon and the more menu in that order", () => {
    render(<InviteGroupsSection {...baseProps} rows={[mockRows[0], notInvited]} />);
    expect(screen.getByRole("heading", { name: "Invites" }).className).toContain("lg:whitespace-nowrap");

    const fullscreen = screen.getByRole("button", { name: "Fullscreen table (Esc to exit)" });
    expect(fullscreen).toHaveAttribute("title", "Fullscreen table (Esc to exit)");
    expect(fullscreen.textContent).toBe("");
    const cluster = Array.from(fullscreen.parentElement!.children);
    expect(cluster).toHaveLength(3);
    expect(cluster[0]).toHaveTextContent(/^Send1$/);
    expect(within(cluster[0] as HTMLElement).getByLabelText("1 invite left to send")).toHaveTextContent("1");
    expect(cluster[1]).toBe(fullscreen);
    expect(within(cluster[2] as HTMLElement).getByRole("button", { name: "More invite actions" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Update Notion/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Notion Sync/ })).toBeNull();
  });

  it("turns Send into a disabled All sent button when nothing is left", () => {
    render(<InviteGroupsSection {...baseProps} rows={[mockRows[0]]} />);
    expect(screen.getByRole("button", { name: "All sent" })).toBeDisabled();
  });

  it("groups the Notion actions above Refresh, Export and Edit templates", () => {
    render(
      <InviteGroupsSection
        {...baseProps}
        rows={[{ ...mockRows[0], notionSyncPending: true }, { ...notInvited, notionChanged: true, notionSyncPending: true }]}
      />,
    );
    fireEvent.click(desktopTrigger());
    const group = screen.getByRole("group", { name: "Notion" });
    expect(within(group).getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Update Notion1 to send",
      "Review Notion edits1",
    ]);
    expect(screen.getByRole("separator")).toBeInTheDocument();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Update Notion1 to send",
      "Review Notion edits1",
      "Refresh",
      "Export CSV",
      "Edit templates",
    ]);
  });

  it("badges the more menu with everything waiting in Notion, and nothing when synced", () => {
    const { unmount } = render(
      <InviteGroupsSection
        {...baseProps}
        rows={[{ ...mockRows[0], notionSyncPending: true }, { ...notInvited, notionChanged: true, notionSyncPending: true }]}
      />,
    );
    expect(within(desktopTrigger()).getByTestId("menu-badge")).toHaveTextContent("2");
    expect(desktopTrigger()).toHaveAccessibleDescription("2 invites waiting in Notion");
    unmount();

    render(<InviteGroupsSection {...baseProps} rows={[mockRows[0]]} />);
    expect(within(desktopTrigger()).queryByTestId("menu-badge")).toBeNull();
  });

  it("shows a spinner while updating Notion and offers to try again after a failure", () => {
    const rows = [{ ...mockRows[0], notionSyncPending: true }];
    const { rerender } = render(<InviteGroupsSection {...baseProps} rows={rows} updatingNotion />);
    fireEvent.click(desktopTrigger());
    const updating = screen.getByRole("menuitem", { name: "Updating Notion…" });
    expect(updating).toBeDisabled();
    expect(updating).toHaveAttribute("aria-busy", "true");
    expect(updating.querySelector(".animate-spin")).not.toBeNull();

    rerender(<InviteGroupsSection {...baseProps} rows={rows} notionUpdateFailed />);
    expect(within(desktopTrigger()).getByTestId("menu-badge")).toHaveTextContent("!");
    const retry = screen.getByRole("menuitem", { name: /^Update failed · Try again/ });
    expect(retry).toBeEnabled();
    expect(retry.className).toContain("text-plum");
    fireEvent.click(retry);
    expect(baseProps.onUpdateNotion).toHaveBeenCalled();
  });

  it("opens the invite card preview from the desktop row menu", () => {
    const onPreviewInvite = vi.fn();
    render(<InviteGroupsSection {...baseProps} rows={[mockRows[0]]} onPreviewInvite={onPreviewInvite} />);
    const table = screen.getByRole("table", { name: "Invites table" });
    fireEvent.click(within(table).getByRole("button", { name: "Actions for Alice Tan & Bob Tan" }));
    fireEvent.click(screen.getByRole("button", { name: "Preview card" }));
    expect(onPreviewInvite).toHaveBeenCalledWith(mockRows[0]);
  });
});
