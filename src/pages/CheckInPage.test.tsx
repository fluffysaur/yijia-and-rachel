import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { CheckInPage } from "./CheckInPage";
import { AuthProvider } from "../components/auth/AuthContext";
import { RsvpModalProvider } from "../components/RsvpModal";
import {
  getGuestCheckInState,
  setActiveCheckInEvent,
} from "../lib/rsvpRepository";
import { seedDemoInvite } from "../lib/testing/seedDemoInvite";

function renderCheckInPage(initialEntries = ["/check-in"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <RsvpModalProvider>
          <Routes>
            <Route path="/check-in" element={<CheckInPage />} />
          </Routes>
        </RsvpModalProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("CheckInPage Component", () => {
  beforeEach(async () => {
    localStorage.clear();
    await setActiveCheckInEvent("ceremony");
  });

  it("renders password gate initially when not authenticated and hides navbar header", () => {
    renderCheckInPage();

    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.getByRole("heading", { name: /wedding check-in/i })).toBeDefined();
    expect(screen.getByLabelText(/invitation password/i)).toBeDefined();
    expect(screen.getByRole("button", { name: /^check-in$/i })).toBeDefined();
  });

  it("shows error for non-existent password", async () => {
    renderCheckInPage();

    const input = screen.getByLabelText(/invitation password/i);
    const submitBtn = screen.getByRole("button", { name: /^check-in$/i });

    fireEvent.change(input, { target: { value: "invalid-password-xyz" } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
    });
  });

  it("authenticates with valid invite password and allows attendee check-in and edit flow", async () => {
    await seedDemoInvite({
      groupName: "The Wang Family",
      invitePassword: "wang-pass-999",
      guests: [
        { name: "David Wang", churchInvited: true, dinnerInvited: true },
        { name: "Elena Wang", churchInvited: true, dinnerInvited: true },
      ],
    });

    renderCheckInPage();

    const input = screen.getByLabelText(/invitation password/i);
    const submitBtn = screen.getByRole("button", { name: /^check-in$/i });

    fireEvent.change(input, { target: { value: "wang-pass-999" } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText("The Wang Family")).toBeDefined();
    });

    const davidCheckbox = screen.getByRole("checkbox", { name: /David Wang/i });
    const elenaCheckbox = screen.getByRole("checkbox", { name: /Elena Wang/i });

    expect(davidCheckbox).toBeDefined();
    expect(elenaCheckbox).toBeDefined();

    fireEvent.click(davidCheckbox);

    const confirmBtn = screen.getByRole("button", { name: /confirm check-in/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText(/you're checked in!/i)).toBeDefined();
      expect(screen.getByText(/Arrived Attendees \(1 of 2\)/i)).toBeDefined();
    });

    const editBtn = screen.getByRole("button", { name: /edit check-in/i });
    fireEvent.click(editBtn);

    await waitFor(() => {
      expect(screen.getByRole("checkbox", { name: /Elena Wang/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole("checkbox", { name: /Elena Wang/i }));
    fireEvent.click(screen.getByRole("button", { name: /confirm check-in/i }));

    await waitFor(() => {
      expect(screen.getByText(/you're checked in!/i)).toBeDefined();
      expect(screen.getByText(/Arrived Attendees \(2 of 2\)/i)).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /check in another group/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /wedding check-in/i })).toBeDefined();
    });
  });

  it("prevents confirming a first check-in when zero attendees are selected", async () => {
    await seedDemoInvite({
      groupName: "The Lim Family",
      invitePassword: "lim-pass-111",
      guests: [
        { name: "Grace Lim", churchInvited: true, dinnerInvited: true },
        { name: "Henry Lim", churchInvited: true, dinnerInvited: true },
      ],
    });

    renderCheckInPage();

    fireEvent.change(screen.getByLabelText(/invitation password/i), {
      target: { value: "lim-pass-111" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^check-in$/i }));

    await waitFor(() => {
      expect(screen.getByText("The Lim Family")).toBeDefined();
    });

    const confirmBtn = screen.getByRole("button", { name: /confirm check-in \(0\)/i });
    expect(confirmBtn).toBeDisabled();
    fireEvent.click(confirmBtn);

    expect(screen.queryByText(/you're checked in!/i)).toBeNull();
    const savedState = await getGuestCheckInState({ invitePassword: "lim-pass-111" });
    expect(savedState.checkedInGuestIds).toEqual([]);

    fireEvent.click(screen.getByRole("checkbox", { name: /Grace Lim/i }));
    expect(screen.getByRole("button", { name: /confirm check-in \(1\)/i })).toBeEnabled();
  });

  it("allows clearing a saved check-in and exits the checked-in summary view", async () => {
    await seedDemoInvite({
      groupName: "The Chen Family",
      invitePassword: "chen-pass-222",
      guests: [
        { name: "Alice Chen", churchInvited: true, dinnerInvited: true, churchCheckedIn: true },
        { name: "Ben Chen", churchInvited: true, dinnerInvited: true },
      ],
    });

    renderCheckInPage(["/check-in?password=chen-pass-222"]);

    expect(screen.getByRole("heading", { name: /wedding check-in/i })).toBeDefined();
    expect(screen.getByLabelText(/invitation password/i)).toHaveValue("");

    fireEvent.change(screen.getByLabelText(/invitation password/i), {
      target: { value: "chen-pass-222" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^check-in$/i }));

    await waitFor(() => {
      expect(screen.getByText(/you're checked in!/i)).toBeDefined();
      expect(screen.getByText(/Arrived Attendees \(1 of 2\)/i)).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /edit check-in/i }));

    await waitFor(() => {
      expect(screen.getByRole("checkbox", { name: /Alice Chen/i })).toHaveAttribute(
        "aria-checked",
        "true",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /clear all/i }));

    const confirmZeroBtn = screen.getByRole("button", { name: /confirm check-in \(0\)/i });
    expect(confirmZeroBtn).toBeEnabled();
    fireEvent.click(confirmZeroBtn);

    await waitFor(() => {
      expect(screen.queryByText(/you're checked in!/i)).toBeNull();
      expect(screen.getByRole("button", { name: /confirm check-in \(0\)/i })).toBeDisabled();
    });

    expect(screen.queryByRole("button", { name: /cancel editing/i })).toBeNull();
    const savedState = await getGuestCheckInState({ invitePassword: "chen-pass-222" });
    expect(savedState.checkedInGuestIds).toEqual([]);
  });

  it("restores saved check-in selections when clicking Cancel Editing", async () => {
    await seedDemoInvite({
      groupName: "The Goh Family",
      invitePassword: "goh-pass-333",
      guests: [
        { name: "Claire Goh", churchInvited: true, dinnerInvited: true, churchCheckedIn: true },
        { name: "Daniel Goh", churchInvited: true, dinnerInvited: true },
      ],
    });

    renderCheckInPage();

    fireEvent.change(screen.getByLabelText(/invitation password/i), {
      target: { value: "goh-pass-333" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^check-in$/i }));

    await waitFor(() => {
      expect(screen.getByText(/you're checked in!/i)).toBeDefined();
      expect(screen.getByText(/Arrived Attendees \(1 of 2\)/i)).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /edit check-in/i }));

    await waitFor(() => {
      expect(screen.getByRole("checkbox", { name: /Claire Goh/i })).toHaveAttribute(
        "aria-checked",
        "true",
      );
    });

    fireEvent.click(screen.getByRole("checkbox", { name: /Claire Goh/i }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Daniel Goh/i }));

    expect(screen.getByRole("checkbox", { name: /Claire Goh/i })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(screen.getByRole("checkbox", { name: /Daniel Goh/i })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    fireEvent.click(screen.getByRole("button", { name: /cancel editing/i }));

    await waitFor(() => {
      expect(screen.getByText(/you're checked in!/i)).toBeDefined();
      expect(screen.getByText(/Arrived Attendees \(1 of 2\)/i)).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /edit check-in/i }));

    await waitFor(() => {
      expect(screen.getByRole("checkbox", { name: /Claire Goh/i })).toHaveAttribute(
        "aria-checked",
        "true",
      );
      expect(screen.getByRole("checkbox", { name: /Daniel Goh/i })).toHaveAttribute(
        "aria-checked",
        "false",
      );
    });
  });

  it("stacks the event switch below the party name on phones and enforces 44px tap target classes", async () => {
    const inviteCode = ["tan", "mobile", "444"].join("-");
    await seedDemoInvite({
      groupName: "The Tan-Fitzgerald Extended Family Celebration Party",
      invitePassword: inviteCode,
      guests: [
        { name: "Alexandra Tan-Fitzgerald", churchInvited: true, dinnerInvited: true },
        { name: "Benjamin Tan-Fitzgerald", churchInvited: true, dinnerInvited: true },
      ],
    });

    renderCheckInPage();

    fireEvent.change(screen.getByLabelText(/invitation password/i), {
      target: { value: inviteCode },
    });
    fireEvent.click(screen.getByRole("button", { name: /^check-in$/i }));

    const heading = await screen.findByRole("heading", {
      name: /The Tan-Fitzgerald Extended Family Celebration Party/i,
    });
    const eventSwitch = screen.getByRole("group", { name: /event switch/i });
    const headerRow = heading.closest("div")?.parentElement;

    expect(headerRow).not.toBeNull();
    expect(headerRow?.className).toContain("flex-col");
    expect(headerRow?.className).toContain("sm:flex-row");
    expect(heading.className).toContain("break-words");

    const churchBtn = screen.getByRole("button", { name: /^church$/i });
    const dinnerBtn = screen.getByRole("button", { name: /^dinner$/i });
    const selectAllBtn = screen.getByRole("button", { name: /select all/i });
    const clearAllBtn = screen.getByRole("button", { name: /clear all/i });
    const editAnotherBtn = screen.getByRole("button", { name: /check in another group/i });

    expect(eventSwitch.className).toContain("w-full");
    expect(eventSwitch.className).toContain("sm:w-auto");
    expect(churchBtn.className).toContain("min-h-11");
    expect(dinnerBtn.className).toContain("min-h-11");
    expect(selectAllBtn.className).toContain("min-h-11");
    expect(clearAllBtn.className).toContain("min-h-11");
    expect(editAnotherBtn.className).toContain("min-h-11");

    const selectionBar = selectAllBtn.closest("div")?.parentElement;
    expect(selectionBar?.className).toContain("flex-wrap");

    fireEvent.click(selectAllBtn);
    fireEvent.click(screen.getByRole("button", { name: /confirm check-in \(2\)/i }));

    await waitFor(() => {
      expect(screen.getByText(/you're checked in!/i)).toBeDefined();
    });

    const summaryAnotherBtn = screen.getByRole("button", { name: /check in another group/i });
    expect(summaryAnotherBtn.className).toContain("min-h-11");
    expect(summaryAnotherBtn.parentElement?.className).toContain("flex-wrap");
  });

  it("uses accessible contrast classes for Arrived, Not arrived, +1, and active event toggle", async () => {
    const inviteCode = ["tan", "pass", "444"].join("-");
    await seedDemoInvite({
      groupName: "The Tan Family",
      invitePassword: inviteCode,
      guests: [
        { name: "Evan Tan", churchInvited: true, dinnerInvited: true, churchCheckedIn: true },
        {
          name: "Plus One",
          isPlusOne: true,
          customName: "Maya Lin",
          churchInvited: true,
          dinnerInvited: true,
        },
      ],
    });

    renderCheckInPage();

    fireEvent.change(screen.getByLabelText(/invitation password/i), {
      target: { value: inviteCode },
    });
    fireEvent.click(screen.getByRole("button", { name: /^check-in$/i }));

    await waitFor(() => {
      expect(screen.getByText(/you're checked in!/i)).toBeDefined();
    });

    const arrivedLabel = screen.getByText("Arrived");
    expect(arrivedLabel.className.split(/\s+/)).toContain("text-sage-text");
    expect(arrivedLabel.className.split(/\s+/)).not.toContain("text-sage");

    const notArrivedLabel = screen.getByText("Not arrived");
    expect(notArrivedLabel.className).toContain("text-taupe");
    expect(notArrivedLabel.className).not.toContain("text-taupe/60");

    const plusOneBadge = screen.getByText("+1");
    expect(plusOneBadge.className).toContain("text-rose-text");

    fireEvent.click(screen.getByRole("button", { name: /edit check-in/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Church" })).toBeDefined();
    });

    const churchToggle = screen.getByRole("button", { name: "Church" });
    expect(churchToggle.className).toContain("bg-sage-text");
    expect(churchToggle.className).toContain("text-white");
  });

});
