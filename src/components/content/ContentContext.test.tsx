import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../../content/wedding";
import { demoDinnerEvent } from "../../data/demo";
import { demoContentErrorStorageKey } from "../../lib/siteContent";
import { ContentProvider, useSiteContent } from "./ContentContext";

const auth = vi.hoisted(() => ({ token: null as string | null, role: null as string | null }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ token: auth.token, role: auth.role }) }));

const env = vi.hoisted(() => ({ demo: false }));
vi.mock("../../lib/supabase", () => ({ isDemoMode: () => env.demo }));

const { id: _ceremonyId, ...ceremonyValue } = demoContent.ceremony;
const { id: _dinnerId, ...dinnerValue } = demoDinnerEvent;
void _ceremonyId;
void _dinnerId;

const stamp = (value: unknown) => ({ value, updatedAt: "2026-12-17T08:30:00+00:00", updatedBy: null });

function response(headline: string, withDinner: boolean) {
    return {
        ok: true,
        json: async () => ({
            sections: {
                hero: stamp({ ...demoContent.hero, headline }),
                story: stamp(demoContent.story),
                ceremony: stamp(ceremonyValue),
                ...(withDinner ? { dinner: stamp(dinnerValue) } : {}),
                faq: stamp({ items: demoContent.faq }),
                qa: stamp({ items: demoContent.qa }),
                contact: stamp(demoContent.contact),
            },
        }),
    };
}

function Probe() {
    const { status, content, retry } = useSiteContent();
    return (
        <div>
            <p data-testid="status">{status}</p>
            <p data-testid="headline">{content?.hero.headline ?? ""}</p>
            <p data-testid="dinner">{content?.dinner?.venueName ?? "none"}</p>
            <button type="button" onClick={retry}>
                retry
            </button>
        </div>
    );
}

const tree = () => (
    <ContentProvider>
        <Probe />
    </ContentProvider>
);

const status = () => screen.getByTestId("status").textContent;

describe("ContentProvider", () => {
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        auth.token = "token-a";
        auth.role = "full";
        env.demo = false;
        localStorage.clear();
        fetchMock = vi.fn().mockResolvedValue(response("First", true));
        vi.stubGlobal("fetch", fetchMock);
    });

    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
    });

    it("goes from loading to ready, sending the session token", async () => {
        render(tree());
        expect(status()).toBe("loading");
        await waitFor(() => expect(status()).toBe("ready"));
        expect(screen.getByTestId("headline")).toHaveTextContent("First");
        expect(screen.getByTestId("dinner")).toHaveTextContent(demoDinnerEvent.venueName);
        expect(fetchMock).toHaveBeenCalledWith("/api/content", expect.objectContaining({ headers: { Authorization: "Bearer token-a" } }));
    });

    it("shows an error, with no bundled text, then loads on retry", async () => {
        fetchMock.mockRejectedValueOnce(new TypeError("offline"));
        render(tree());
        await waitFor(() => expect(status()).toBe("error"));
        expect(screen.getByTestId("headline")).toHaveTextContent("");

        fireEvent.click(screen.getByRole("button", { name: "retry" }));
        expect(status()).toBe("loading");
        await waitFor(() => expect(status()).toBe("ready"));
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("treats a malformed or failed answer as an error", async () => {
        fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ sections: {} }) });
        render(tree());
        await waitFor(() => expect(status()).toBe("error"));
        cleanup();

        fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({}) });
        render(tree());
        await waitFor(() => expect(status()).toBe("error"));
    });

    it("does not fetch without a session", async () => {
        auth.token = null;
        auth.role = null;
        render(tree());
        await act(async () => undefined);
        expect(status()).toBe("loading");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("loads again when the session changes", async () => {
        const view = render(tree());
        await waitFor(() => expect(screen.getByTestId("headline")).toHaveTextContent("First"));

        auth.token = "token-b";
        auth.role = "lunch";
        fetchMock.mockResolvedValueOnce(response("Second", false));
        view.rerender(tree());
        expect(status()).toBe("loading");
        await waitFor(() => expect(screen.getByTestId("headline")).toHaveTextContent("Second"));
        expect(screen.getByTestId("dinner")).toHaveTextContent("none");
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("drops an answer that arrives after unmount", async () => {
        let signal: AbortSignal | undefined;
        fetchMock.mockImplementationOnce((_url: string, init: RequestInit) => {
            signal = init.signal as AbortSignal;
            return new Promise(() => undefined);
        });
        const view = render(tree());
        view.unmount();
        expect(signal?.aborted).toBe(true);
    });

    describe("demo mode", () => {
        beforeEach(() => {
            env.demo = true;
        });

        it("serves the bundled demo copy without any request", () => {
            render(tree());
            expect(status()).toBe("ready");
            expect(screen.getByTestId("headline")).toHaveTextContent(demoContent.hero.headline);
            expect(screen.getByTestId("dinner")).toHaveTextContent(demoDinnerEvent.venueName);
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it("gives lunch guests no dinner", () => {
            auth.role = "lunch";
            render(tree());
            expect(screen.getByTestId("dinner")).toHaveTextContent("none");
        });

        it("can be forced into the error state, and retry reads the switch again", () => {
            localStorage.setItem(demoContentErrorStorageKey, "true");
            render(tree());
            expect(status()).toBe("error");

            localStorage.removeItem(demoContentErrorStorageKey);
            fireEvent.click(screen.getByRole("button", { name: "retry" }));
            expect(status()).toBe("ready");
            expect(fetchMock).not.toHaveBeenCalled();
        });
    });
});
