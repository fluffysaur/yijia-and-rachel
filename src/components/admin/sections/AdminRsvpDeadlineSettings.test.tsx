import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as repository from "../../../lib/rsvpRepository";
import { AdminRsvpDeadlineSettings } from "./AdminRsvpDeadlineSettings";

vi.mock("../../../lib/rsvpRepository", () => ({
    getRsvpSettings: vi.fn(),
    updateRsvpSettings: vi.fn(),
}));

const getSettings = vi.mocked(repository.getRsvpSettings);
const updateSettings = vi.mocked(repository.updateRsvpSettings);

const liveDeadline = "2027-06-01T12:00:00.000Z";

beforeEach(() => {
    vi.resetAllMocks();
});

describe("AdminRsvpDeadlineSettings", () => {
    it("locks the input, Clear and Save after a failed load, never calls update, then recovers on retry", async () => {
        getSettings.mockRejectedValueOnce(new Error("Network down")).mockResolvedValue({ rsvpDeadline: liveDeadline });
        render(<AdminRsvpDeadlineSettings />);

        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the RSVP deadline.");
        expect(screen.getByLabelText("Deadline")).toBeDisabled();
        expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Save deadline" })).toBeDisabled();
        fireEvent.click(screen.getByRole("button", { name: "Save deadline" }));
        expect(updateSettings).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Try again" }));

        await waitFor(() => expect(screen.getByLabelText("Deadline")).toBeEnabled());
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(screen.getByLabelText("Deadline")).not.toHaveValue("");
        expect(screen.getByRole("button", { name: "Save deadline" })).toBeEnabled();
    });

    it("says Save removes the deadline once a live deadline is cleared, and undoes that on edit", async () => {
        getSettings.mockResolvedValue({ rsvpDeadline: liveDeadline });
        updateSettings.mockResolvedValue({ rsvpDeadline: null });
        render(<AdminRsvpDeadlineSettings />);

        await waitFor(() => expect(screen.getByLabelText("Deadline")).toBeEnabled());
        expect(screen.queryByText(/remove the deadline/i)).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Clear" }));
        expect(screen.getByText("Save to remove the deadline. Guests will be able to RSVP with no cut-off.")).toBeVisible();
        expect(screen.getByRole("button", { name: "Remove deadline" })).toBeEnabled();

        fireEvent.click(screen.getByRole("button", { name: "Remove deadline" }));
        expect(await screen.findByText("RSVP deadline removed.")).toBeVisible();
        expect(updateSettings).toHaveBeenCalledWith({ rsvpDeadline: null });
    });

    it("announces a failed save as an alert and a successful save as a status", async () => {
        getSettings.mockResolvedValue({ rsvpDeadline: liveDeadline });
        updateSettings.mockRejectedValueOnce(new Error("Unable to save RSVP deadline.")).mockResolvedValue({
            rsvpDeadline: liveDeadline,
        });
        render(<AdminRsvpDeadlineSettings />);

        await waitFor(() => expect(screen.getByLabelText("Deadline")).toBeEnabled());
        fireEvent.click(screen.getByRole("button", { name: "Save deadline" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Unable to save RSVP deadline.");

        fireEvent.click(screen.getByRole("button", { name: "Save deadline" }));
        expect(await screen.findByRole("status")).toHaveTextContent("RSVP deadline saved.");
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
});
