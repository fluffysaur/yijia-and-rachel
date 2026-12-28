import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { InviteGroup, InviteGuest, RsvpResponse } from "../types/rsvp";
import {
    familyDraft,
    familyInvite,
    savedDraft,
    savedFamilyInvite,
    savedRsvp,
    soloDraft,
    soloInvite,
} from "../lib/testing/rsvpPayloadFixtures";
import { RsvpForm } from "./RsvpForm";

function makeGuest(id: string, name: string, overrides: Partial<InviteGuest> = {}): InviteGuest {
    return { ...soloInvite.guests[0], id, name, ...overrides };
}

const inviteGroup: InviteGroup = {
    id: "invite-1",
    groupName: "Alexandrina Montgomery-Featherstone",
    guests: [
        makeGuest("g-1", "Alexandrina Montgomery-Featherstone"),
        makeGuest("g-2", "Plus One", { sortOrder: 1, isPlusOne: true, slotType: "plus_one" }),
    ],
};
const main = "Alexandrina Montgomery-Featherstone";

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => fireEvent.click(button(name));
const group = (who: string) => screen.getByRole("group", { name: `Response for ${who}` });
const answer = (who: string, choice: "Accept" | "Decline") =>
    fireEvent.click(within(group(who)).getByRole("button", { name: choice }));
const person = (who: string) => within(screen.getByRole("group", { name: who }));
const type = (label: string | RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
const heading = () => screen.getByRole("heading", { level: 2 });
const alerts = () => screen.queryAllByRole("alert").map((node) => node.textContent);
const step = () => screen.getByText(/^Step \d of \d$/).textContent;

function renderForm(props: Partial<Parameters<typeof RsvpForm>[0]> = {}) {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const view = render(<RsvpForm inviteGroup={inviteGroup} onSubmit={onSubmit} submitting={false} {...props} />);
    return { onSubmit, ...view };
}

describe("RsvpForm payload", () => {
    it("sends the same draft as before for one guest", () => {
        const { onSubmit } = renderForm({ inviteGroup: soloInvite });
        answer("Jordan Demo", "Accept");
        fireEvent.change(screen.getByRole("combobox"), { target: { value: "Halal" } });
        fireEvent.click(screen.getByText("Vegan", { selector: "button" }));
        type("Other dietary needs", "no shellfish");
        press("Next");
        type("Remarks", "See you there");
        press("Submit RSVP");
        expect(onSubmit.mock.calls[0][0]).toStrictEqual(soloDraft);
    });

    it("sends the same draft as before for a family, without placeholder labels", () => {
        const { onSubmit } = renderForm({ inviteGroup: familyInvite });
        answer("Casey Demo", "Accept");
        answer("Your guest", "Accept");
        answer("Child 1", "Accept");
        answer("Child 2", "Decline");
        press("Next");
        fireEvent.click(person("Casey Demo").getByLabelText("Dinner Banquet"));
        fireEvent.change(person("Your guest").getByLabelText(/Guest name/), { target: { value: "Riley Demo" } });
        fireEvent.change(person("Child 1").getByLabelText(/Child's name/), { target: { value: "Millie Demo" } });
        press("Back");
        answer("Riley Demo", "Decline");
        press("Next");
        press("Next");
        press("Next");
        press("Submit RSVP");
        expect(onSubmit.mock.calls[0][0]).toStrictEqual(familyDraft);
    });

    it("sends a saved reply back unchanged, opening on the check step", () => {
        const { onSubmit } = renderForm({
            inviteGroup: savedFamilyInvite,
            initialRsvp: savedRsvp,
            submitLabel: "Save RSVP",
        });
        expect(heading()).toHaveTextContent("Check your reply");
        expect(screen.getByLabelText("Responder name")).toHaveValue("Riley Demo");
        press("Save RSVP");
        expect(onSubmit.mock.calls[0][0]).toStrictEqual(savedDraft);
    });
});

describe("RsvpForm steps", () => {
    it("asks one person on one screen, then checks, with their name as responder", () => {
        renderForm({ inviteGroup: soloInvite });
        expect(step()).toBe("Step 1 of 2");
        expect(screen.queryByRole("alert")).toBeNull();
        answer("Jordan Demo", "Accept");
        expect(screen.getByLabelText("Church & Lunch")).toBeChecked();
        expect(screen.getByLabelText("Dinner Banquet")).toBeChecked();
        expect(screen.getByLabelText("Dinner meal")).toBeInTheDocument();
        press("Next");
        expect(step()).toBe("Step 2 of 2");
        expect(screen.getByLabelText("Responder name")).toHaveValue("Jordan Demo");
    });

    it("prefills the only named guest, and leaves the name blank when there are two", () => {
        const two = { ...inviteGroup, guests: [inviteGroup.guests[0], makeGuest("g-3", "Sam Demo")] };
        renderForm({ inviteGroup: two });
        answer(main, "Decline");
        answer("Sam Demo", "Decline");
        press("Next");
        expect(screen.getByLabelText("Responder name")).toHaveValue("");
    });

    it("prefills the main guest on an invite with places", () => {
        renderForm();
        answer(main, "Decline");
        answer("Your guest", "Decline");
        expect(step()).toBe("Step 1 of 2");
        press("Next");
        expect(heading()).toHaveTextContent("Check your reply");
        expect(screen.getByLabelText("Responder name")).toHaveValue(main);
    });

    it("walks a group through who, parts, food and check, keeping answers on the way back", () => {
        renderForm();
        expect(step()).toBe("Step 1 of 4");
        answer(main, "Accept");
        answer("Your guest", "Accept");
        press("Next");
        expect(heading()).toHaveTextContent("Which parts can you join?");
        expect(heading()).toHaveFocus();
        type(/Guest name/, "Riley Demo");
        press("Next");
        expect(heading()).toHaveTextContent("Anything we should know about food?");
        fireEvent.click(person("Riley Demo").getByText("Vegan", { selector: "button" }));
        press("Back");
        press("Back");
        expect(within(group("Riley Demo")).getByRole("button", { name: "Accept" })).toHaveAttribute("aria-pressed", "true");
        press("Next");
        expect(screen.getByLabelText(/Guest name/)).toHaveValue("Riley Demo");
        press("Next");
        expect(person("Riley Demo").getByText("Vegan", { selector: "button" })).toHaveAttribute("aria-pressed", "true");
    });

    it("blocks Next with the error beside the person it is about", () => {
        renderForm({ inviteGroup: familyInvite });
        press("Next");
        expect(step()).toBe("Step 1 of 4");
        expect(person("Child 2").getByRole("alert")).toHaveTextContent("Please choose Accept or Decline for Child 2.");
        expect(person("Your guest").getByRole("alert")).toHaveTextContent("Please choose Accept or Decline for your guest.");
        expect(within(group("Casey Demo")).getByRole("button", { name: "Accept" })).toHaveFocus();

        answer("Casey Demo", "Accept");
        answer("Your guest", "Accept");
        answer("Child 1", "Accept");
        answer("Child 2", "Decline");
        expect(alerts()).toEqual([]);
        press("Next");
        fireEvent.click(person("Casey Demo").getByLabelText("Church & Lunch"));
        fireEvent.click(person("Casey Demo").getByLabelText("Dinner Banquet"));
        press("Next");
        expect(heading()).toHaveTextContent("Which parts can you join?");
        expect(alerts()).toEqual([
            "Please select at least one event for Casey Demo, or choose Decline.",
            "Please enter a name for your guest.",
            "Please enter a name for Child 1.",
        ]);
        expect(person("Child 1").getByLabelText(/Child's name/)).toHaveAccessibleDescription("Please enter a name for Child 1.");
    });

    it("starts unanswered, ticks invited events on Accept and drops them on Decline", () => {
        const { onSubmit } = renderForm();
        for (const name of ["Accept", "Decline"]) {
            expect(within(group(main)).getByRole("button", { name })).toHaveAttribute("aria-pressed", "false");
        }
        expect(screen.queryByText(/decline all/i)).toBeNull();

        answer(main, "Accept");
        answer("Your guest", "Decline");
        press("Next");
        expect(screen.getByLabelText("Church & Lunch")).toBeChecked();
        expect(screen.getByLabelText("Dinner Banquet")).toBeChecked();
        press("Back");
        answer(main, "Decline");
        expect(screen.queryByLabelText("Church & Lunch")).toBeNull();
        press("Next");
        press("Submit RSVP");
        expect(onSubmit.mock.calls[0][0].guests).toMatchObject([
            { churchAttending: false, dinnerAttending: false },
            { churchAttending: false, dinnerAttending: false },
        ]);
    });

    it("keeps the usual message for a single child", () => {
        const child = { isPlusOne: true, slotType: "child" as const, dinnerInvited: false };
        const { onSubmit } = renderForm({ inviteGroup: { ...inviteGroup, guests: [makeGuest("k-1", "Child", child)] } });
        expect(screen.queryByText("+1")).toBeNull();
        answer("Child", "Accept");
        press("Next");
        press("Next");
        expect(alerts()).toEqual(["Please enter a name for each child who is coming."]);
        type(/Child's name/, "Millie");
        press("Next");
        press("Next");
        type("Responder name", "Alex");
        press("Submit RSVP");
        expect(onSubmit.mock.calls[0][0].guests[0]).toMatchObject({ guestId: "k-1", customName: "Millie" });
    });

    it("never sends on Enter", () => {
        const { onSubmit, container } = renderForm({ inviteGroup: soloInvite });
        const form = container.querySelector("form")!;
        answer("Jordan Demo", "Accept");
        // fireEvent returns false when the key press was cancelled, so no implicit submission follows.
        expect(fireEvent.keyDown(screen.getByLabelText("Other dietary needs"), { key: "Enter" })).toBe(false);
        fireEvent.submit(form);
        expect(heading()).toHaveTextContent("Will you join us?");
        press("Next");
        expect(fireEvent.keyDown(screen.getByLabelText("Responder name"), { key: "Enter" })).toBe(false);
        expect(fireEvent.keyDown(screen.getByLabelText("Remarks"), { key: "Enter" })).toBe(true);
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("takes the guest to the first problem on submit", () => {
        const invalid = {
            ...savedFamilyInvite,
            guests: savedFamilyInvite.guests.map((guest) => (guest.id === "f-3" ? { ...guest, customName: null } : guest)),
        };
        const { onSubmit } = renderForm({ inviteGroup: invalid, initialRsvp: savedRsvp });
        press("Submit RSVP");
        expect(onSubmit).not.toHaveBeenCalled();
        expect(heading()).toHaveTextContent("Which parts can you join?");
        expect(screen.getByLabelText(/Child's name/)).toHaveFocus();
    });

    it("shows a missing responder name beside the field", () => {
        const { onSubmit } = renderForm({ inviteGroup: soloInvite });
        answer("Jordan Demo", "Decline");
        press("Next");
        type("Responder name", " ");
        press("Submit RSVP");
        expect(onSubmit).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Responder name")).toHaveAccessibleDescription(
            "Please enter the name of the person submitting this RSVP.",
        );
        expect(screen.getByLabelText("Responder name")).toHaveFocus();
    });

    it("goes back to the answers from a Change link", () => {
        renderForm({ inviteGroup: savedFamilyInvite, initialRsvp: savedRsvp });
        expect(screen.getByText("Halal, no beef")).toBeInTheDocument();
        expect(screen.getByText("Vegetarian")).toBeInTheDocument();
        press("Change answers for Riley Demo");
        expect(within(group("Riley Demo")).getByRole("button", { name: "Decline" })).toHaveAttribute("aria-pressed", "true");
    });

    it("shows a send failure by the button and keeps the answers", () => {
        const { rerender, onSubmit } = renderForm({ inviteGroup: soloInvite });
        answer("Jordan Demo", "Accept");
        press("Next");
        type("Remarks", "See you");
        rerender(
            <RsvpForm inviteGroup={soloInvite} onSubmit={onSubmit} submitting={false} submitError="Unable to reach RSVP service." />,
        );
        expect(screen.getByRole("alert")).toHaveTextContent("Unable to reach RSVP service.");
        expect(screen.getByRole("alert").className).toContain("text-plum");
        expect(screen.getByRole("alert").nextElementSibling).toContainElement(button("Submit RSVP"));
        expect(screen.getByLabelText("Remarks")).toHaveValue("See you");
    });
});

describe("RsvpForm once RSVPs close", () => {
    const fallback = <p>Closed screen</p>;

    it("shows the closed screen to someone who had not typed anything", () => {
        renderForm({ closed: true, closedFallback: fallback });
        expect(screen.getByText("Closed screen")).toBeInTheDocument();
    });

    it("keeps typed answers on screen but not sendable", () => {
        const { rerender, onSubmit } = renderForm({ closedFallback: fallback });
        answer(main, "Accept");
        answer("Your guest", "Accept");
        press("Next");
        type(/Guest name/, "Riley Demo");
        rerender(<RsvpForm inviteGroup={inviteGroup} onSubmit={onSubmit} submitting={false} closed closedFallback={fallback} />);

        expect(screen.queryByText("Closed screen")).toBeNull();
        expect(screen.getByRole("alert")).toHaveTextContent(
            "The RSVP deadline has passed. Please contact us for changes. These answers have not been sent.",
        );
        expect(screen.getByText("Riley Demo")).toBeInTheDocument();
        expect(screen.getByLabelText("Responder name")).toHaveValue(main);
        expect(screen.getByLabelText("Responder name")).toHaveAttribute("readonly");
        expect(screen.queryByRole("button", { name: /Submit|Save|Next|Back|Change/ })).toBeNull();
    });
});

describe("RsvpForm name fix", () => {
    const sendFix = () => vi.fn().mockImplementation(async (_guestId: string, name: string) => name);
    const fix = () => press(/^Fix how/);

    it("puts a pencil beside main guests only, and only when sending is wired up", () => {
        const { rerender } = renderForm();
        expect(screen.queryByRole("button", { name: /^Fix how/ })).toBeNull();

        rerender(<RsvpForm inviteGroup={inviteGroup} onSubmit={vi.fn()} submitting={false} onSuggestNameFix={sendFix()} />);
        expect(button(`Fix how ${main} is written`)).toBeInTheDocument();
        expect(screen.getAllByRole("button", { name: /^Fix how/ })).toHaveLength(1);
    });

    it("saves the fix straight away, leaves the name alone and never sends the RSVP", async () => {
        const onSuggestNameFix = sendFix();
        const { onSubmit } = renderForm({ onSuggestNameFix });
        fix();
        type("How should it read?", "Alexandrina M. Featherstone");
        press("Send");

        expect(await screen.findByText("Fix sent: Alexandrina M. Featherstone")).toBeInTheDocument();
        expect(onSuggestNameFix).toHaveBeenCalledWith("g-1", "Alexandrina M. Featherstone");
        expect(onSubmit).not.toHaveBeenCalled();
        expect(screen.queryByText("Alexandrina M. Featherstone")).toBeNull();
        expect(screen.getAllByText(main).length).toBeGreaterThan(0);
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("shows a fix already pending on the invite and lets a new one replace it", async () => {
        const withPending: InviteGroup = {
            ...inviteGroup,
            guests: [{ ...inviteGroup.guests[0], suggestedName: "Alex Featherstone" }, inviteGroup.guests[1]],
        };
        renderForm({ inviteGroup: withPending, onSuggestNameFix: sendFix() });
        expect(screen.getByText("Fix sent: Alex Featherstone")).toBeInTheDocument();

        fix();
        expect(screen.getByLabelText("How should it read?")).toHaveValue("Alex Featherstone");
        type("How should it read?", "Alexandrina Featherstone");
        press("Send");

        expect(await screen.findByText("Fix sent: Alexandrina Featherstone")).toBeInTheDocument();
        expect(screen.queryByText("Fix sent: Alex Featherstone")).toBeNull();
    });
});

describe("RsvpForm editing", () => {
    it("initialises Accept and Decline from the saved reply", () => {
        const existing: InviteGroup = {
            ...inviteGroup,
            guests: [
                inviteGroup.guests[0],
                { ...inviteGroup.guests[1], customName: "Julian Vance", churchAttending: true },
            ],
        };
        const rsvp: RsvpResponse = { ...savedRsvp, inviteGroupId: "invite-1", responderName: main };
        renderForm({ inviteGroup: existing, initialRsvp: rsvp });
        press(`Change answers for ${main}`);

        expect(within(group(main)).getByRole("button", { name: "Decline" })).toHaveAttribute("aria-pressed", "true");
        expect(within(group("Julian Vance")).getByRole("button", { name: "Accept" })).toHaveAttribute("aria-pressed", "true");
    });
});
