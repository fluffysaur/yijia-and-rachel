import { useEffect, useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useAuth } from "../components/auth/AuthContext";
import { EntryGate } from "../components/auth/EntryGate";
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

/** The password page's line on a bare `/invite`, where the guest lost the link's password rather than mistyped it. */
const bareLinkIntro = "Enter the password from your invitation to open it.";

/** What the envelope is opened for: an invite, or a general link not replied to yet. */
type OpenedInvite = InviteWithRsvp | { generalInviteId: string };

/**
 * Landing page for a personal invite link (`/invite#<password>`): signs the guest in without typing,
 * then shows their sealed envelope. The password sits after `#`, so it never reaches the server logs;
 * it is wiped from the address straight away.
 *
 * A bare `/invite` (a link preview tap that dropped the `#`, or a typed address) asks for the password
 * here, then opens the envelope. A guest who is already signed in goes straight to their envelope.
 */
export function InviteLinkPage() {
    const { role } = useAuth();
    const location = useLocation();
    // Read once, before the hash is wiped. An admin who taps a guest's link stays signed in as admin.
    const [password] = useState(() => parseInviteLinkHash(location.hash));
    const [hadHash] = useState(() => location.hash.length > 1);
    const [startedAsAdmin] = useState(role === "admin");

    if (startedAsAdmin) {
        return (
            <Navigate
                to="/admin"
                replace
            />
        );
    }

    if (password) return <LinkSignIn password={password} />;

    // Something after `#` that is not a password: a broken link.
    if (hadHash) {
        return (
            <Navigate
                to="/"
                replace
                state={invalidLinkState}
            />
        );
    }

    return (
        <EntryGate intro={bareLinkIntro}>
            <SignedInInvite />
        </EntryGate>
    );
}

/** Signs the guest in with the link's password, then shows their envelope. */
function LinkSignIn({ password }: { password: string }) {
    const { signIn } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [failure, setFailure] = useState<string | null>(null);
    const [invite, setInvite] = useState<OpenedInvite | null>(null);
    const [attempt, setAttempt] = useState(0);

    // Wipe the password from the address and history.
    useEffect(() => {
        if (location.hash) {
            navigate({ pathname: location.pathname, search: location.search }, { replace: true });
        }
    }, [location.hash, location.pathname, location.search, navigate]);

    useEffect(() => {
        let active = true;
        signIn(password, { via: "link" })
            .then(async (session) => {
                // A general link's guest has no invite until they reply.
                if (!session.inviteGroupId && session.generalInviteId) {
                    if (active) setInvite({ generalInviteId: session.generalInviteId });
                    return;
                }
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
    }, [attempt, navigate, password, signIn]);

    return (
        <InviteStage
            invite={invite}
            signInError={
                failure
                    ? {
                          message: failure,
                          onRetry: () => {
                              setFailure(null);
                              setAttempt((value) => value + 1);
                          },
                          onPassword: () => navigate("/", { replace: true }),
                      }
                    : null
            }
        />
    );
}

/** The signed-in guest's envelope, on a bare `/invite`. */
function SignedInInvite() {
    const { session } = useAuth();
    const navigate = useNavigate();
    const groupId = session?.inviteGroupId ?? null;
    const [invite, setInvite] = useState<OpenedInvite | null>(null);
    const generalInviteId = groupId ? null : (session?.generalInviteId ?? null);

    useEffect(() => {
        if (generalInviteId) return;
        let active = true;
        // If the envelope's details will not load, the site still opens.
        const load = groupId ? getInviteWithRsvp(groupId).catch(() => null) : Promise.resolve(null);
        void load.then((found) => {
            if (!active) return;
            if (found) {
                setInvite(found);
            } else {
                navigate("/", { replace: true });
            }
        });

        return () => {
            active = false;
        };
    }, [generalInviteId, groupId, navigate]);

    const opened = useMemo(() => (generalInviteId ? { generalInviteId } : invite), [generalInviteId, invite]);

    return (
        <InviteStage
            invite={opened}
            signInError={null}
        />
    );
}

/** One stage throughout: the monogram ring draws while the invite loads, then becomes the seal of the envelope. */
function InviteStage({ invite, signInError }: { invite: OpenedInvite | null; signInError: InviteLoadError | null }) {
    const { role } = useAuth();
    const { openRsvp } = useRsvpModal();
    const { status: contentStatus, content, retry: retryContent } = useSiteContent();
    const navigate = useNavigate();

    // The envelope needs the lunch and dinner details, so a failed load stops here with a retry.
    const contentFailed = Boolean(invite) && contentStatus === "error";
    const loadError: InviteLoadError | null = contentFailed
        ? {
              message: "We couldn't load your invitation details. Check your connection and try again.",
              onRetry: retryContent,
          }
        : signInError;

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
