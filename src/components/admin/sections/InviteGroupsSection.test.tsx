import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { InviteGroupsSection } from "./InviteGroupsSection";
import type { AdminInviteRow } from "../types";

const mockInvitePassword = ["mock", "test", "invite", "pass"].join("-");

const mockRows: AdminInviteRow[] = [
  {
    id: "invite-1",
    groupName: "Tan Family",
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
  it("renders check-in checkboxes, +1 badge, live check-in chip, and no visible Actions header in Church view", () => {
    const handleToggleCheckIn = vi.fn();

    render(
      <InviteGroupsSection
        rows={mockRows}
        filter=""
        onFilterChange={vi.fn()}
        onAddInvite={vi.fn()}
        onSyncNotion={vi.fn()}
        onImportCsv={vi.fn()}
        onRefresh={vi.fn()}
        loading={false}
        refreshing={false}
        onExport={vi.fn()}
        onToggleCheckIn={handleToggleCheckIn}
        onInviteMessage={vi.fn()}
        onEditRsvp={vi.fn()}
        onDeleteInvite={vi.fn()}
      />,
    );

    const churchTab = screen.getByRole("button", { name: /church/i });
    fireEvent.click(churchTab);

    expect(screen.getByRole("columnheader", { name: /check-in/i })).toBeDefined();
    expect(screen.getByText("1 of 2 checked in")).toBeDefined();
    expect(screen.getByText("+1")).toBeDefined();

    const aliceCheckbox = screen.getByRole("checkbox", { name: "Check in Alice Tan" });
    const bobCheckbox = screen.getByRole("checkbox", { name: "Check in Bob Tan" });
    expect(aliceCheckbox.getAttribute("aria-checked")).toBe("true");
    expect(bobCheckbox.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(bobCheckbox);
    expect(handleToggleCheckIn).toHaveBeenCalledWith(mockRows[0], "ceremony", "guest-bob");

    const actionsHeader = screen.getByText("Actions");
    expect(actionsHeader.classList.contains("sr-only")).toBe(true);
  });

  it("handles entering and exiting fullscreen mode", () => {
    render(
      <InviteGroupsSection
        rows={mockRows}
        filter=""
        onFilterChange={vi.fn()}
        onAddInvite={vi.fn()}
        onSyncNotion={vi.fn()}
        onImportCsv={vi.fn()}
        onRefresh={vi.fn()}
        loading={false}
        refreshing={false}
        onExport={vi.fn()}
        onToggleCheckIn={vi.fn()}
        onInviteMessage={vi.fn()}
        onEditRsvp={vi.fn()}
        onDeleteInvite={vi.fn()}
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

  it("shows Sync from Notion and hides manual add when the list is managed in Notion", () => {
    const handleSync = vi.fn();
    const props = {
      filter: "",
      onFilterChange: vi.fn(),
      onAddInvite: vi.fn(),
      onSyncNotion: handleSync,
      onImportCsv: vi.fn(),
      onRefresh: vi.fn(),
      loading: false,
      refreshing: false,
      onExport: vi.fn(),
      onToggleCheckIn: vi.fn(),
      onInviteMessage: vi.fn(),
      onEditRsvp: vi.fn(),
      onDeleteInvite: vi.fn(),
    };

    const { rerender } = render(<InviteGroupsSection rows={mockRows} {...props} />);
    expect(screen.getByRole("button", { name: /add invite/i })).toBeDefined();

    rerender(
      <InviteGroupsSection rows={mockRows.map((row) => ({ ...row, notionGroupKey: "group:tan family" }))} {...props} />,
    );
    expect(screen.queryByRole("button", { name: /add invite/i })).toBeNull();
    expect(screen.getByText(/managed in Notion/i)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /sync from notion/i }));
    expect(handleSync).toHaveBeenCalledTimes(1);
  });
});
