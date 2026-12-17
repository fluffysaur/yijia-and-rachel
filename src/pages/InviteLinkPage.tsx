import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useAuth } from "../components/auth/AuthContext";
import { useSiteContent } from "../components/content/ContentContext";
import { InviteOpening, type InviteLoadError } from "../components/invite/InviteOpening";
import { useRsvpModal } from "../components/RsvpModalContext";
import { parseInviteLinkHash } from "../lib/inviteLink";
import { buildInvitation } from "../lib/inviteOpening";
import { getInviteWithRsvp } from "../lib/rsvpRepository";
import type { InviteWithRsvp } from "../types/rsvp";
import { SignInError } from "../lib/signInError";

/** Router state that tells the password page an invite link did not work. */
const invalidLinkState = { inviteLink: "invalid" } as const;

/** Router state that tells the home page to fade in from the white the invite card faded to. */
const fromInviteState = { fromInvite: true } as const;

/**
 * Landing page for a personal invite link (`/invite#<password>`): signs the guest in without typing,
 * then shows their sealed envelope. The password sits after `#`, so it never reaches the server logs;
 * it is wiped from the address straight away.
 */
export function InviteLinkPage() {
    const { role, signIn } = useAuth();
    const { openRsvp } = useRsvpModal();
    const { status: contentStatus, content, retry: retryContent } = useSiteContent();
    const location = useLocation();
    const navigate = useNavigate();
    // Read once, before the hash is wiped. An admin who taps a guest's link stays signed in as admin.
    const [password] = useState(() => parseInviteLinkHash(location.hash));
    const [startedAsAdmin] = useState(role === "admin");
    const [failure, setFailure] = useState<string | null>(null);
    // The guest's invite once signed in; the envelope opens when the site copy has loaded too.
    const [invite, setInvite] = useState<InviteWithRsvp | null>(null);
    const [attempt, setAttempt] = useState(0);

    // Otherwise <Navigate> below replaces the whole entry, hash included.
    const signingIn = Boolean(password) && !startedAsAdmin;

    useEffect(() => {
        if (signingIn && location.hash) {
            navigate({ pathname: location.pathname, search: location.search }, { replace: true });
        }
    }, [location.hash, location.pathname, location.search, navigate, signingIn]);

    useEffect(() => {
        if (!signingIn || !password) return;

        let active = true;
        signIn(password, { via: "link" })
            .then(async (session) => {
                // Signed in either way: if the envelope's details will not load, the site still opens.
                const found = await getInviteWithRsvp(session.inviteGroupId ?? "").catch(() => null);
                if (!active) return;
                if (found) {
                    setInvite(found);
                } else {
                    navigate("/", { replace: true });
                }
            })
            .catch((error: unknown) => {
                if (!active) return;
                if (error instanceof SignInError && error.kind === "unavailable") {
                    setFailure(error.message);
                } else {
                    navigate("/", { replace: true, state: invalidLinkState });
                }
            });

        return () => {
            active = false;
        };
    }, [attempt, navigate, password, signIn, signingIn]);

    // The envelope needs the lunch and dinner details, so a failed load stops here with a retry.
    const contentFailed = Boolean(invite) && contentStatus === "error";
    const failureMessage = contentFailed ? "We couldn't load your invitation details. Check your connection and try again." : failure;

    if (startedAsAdmin) {
        return (
            <Navigate
                to="/admin"
                replace
            />
        );
    }

    if (!password) {
        return (
            <Navigate
                to="/"
                replace
                state={invalidLinkState}
            />
        );
    }

    const loadError: InviteLoadError | null = failureMessage
        ? {
              message: failureMessage,
              onRetry: () => {
                  if (contentFailed) {
                      retryContent();
                      return;
                  }
                  setFailure(null);
                  setAttempt((value) => value + 1);
              },
              onPassword: contentFailed ? undefined : () => navigate("/", { replace: true }),
          }
        : null;

    // One stage throughout: the winged letter flies while we sign in, then lands as the sealed envelope.
    return (
        <InviteOpening
            invitation={invite && contentStatus === "ready" ? buildInvitation(content, role, invite) : null}
            loadError={loadError}
            onRsvp={() => {
                navigate("/", { replace: true, state: fromInviteState });
                openRsvp();
            }}
            onViewSite={() => navigate("/", { replace: true, state: fromInviteState })}
        />
    );
}
