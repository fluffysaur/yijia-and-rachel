import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveDashboardPath } from "../../lib/adminView";
import { AdminSiteView } from "./AdminSiteView";
import { useViewRole } from "./AdminSiteViewContext";

vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ role: "admin" }) }));

function ViewRole() {
    return <p data-testid="role">{useViewRole()}</p>;
}

function renderSite() {
    return render(
        <MemoryRouter>
            <AdminSiteView>
                <ViewRole />
            </AdminSiteView>
        </MemoryRouter>,
    );
}

describe("AdminSiteView", () => {
    beforeEach(() => sessionStorage.clear());

    it("starts on the dinner version and keeps the chosen version through a refresh", () => {
        const { unmount } = renderSite();
        expect(screen.getByTestId("role")).toHaveTextContent("full");

        fireEvent.click(screen.getByRole("button", { name: /Lunch/ }));
        expect(screen.getByTestId("role")).toHaveTextContent("lunch");
        expect(screen.getByRole("button", { name: /Lunch/ })).toHaveAttribute("aria-pressed", "true");

        unmount();
        renderSite();
        expect(screen.getByTestId("role")).toHaveTextContent("lunch");
    });

    it("leads back to the dashboard tab the admin left", () => {
        saveDashboardPath("?tab=content");
        renderSite();
        expect(screen.getByRole("link", { name: /dashboard/i })).toHaveAttribute("href", "/admin?tab=content");
    });

    it("marks the page for anchor offsets only while shown", () => {
        const { unmount } = renderSite();
        expect(document.documentElement).toHaveAttribute("data-admin-site");
        unmount();
        expect(document.documentElement).not.toHaveAttribute("data-admin-site");
    });
});
