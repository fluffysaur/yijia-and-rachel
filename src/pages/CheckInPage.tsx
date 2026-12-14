import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams, Link } from "react-router";
import { Check, ChevronRight, Edit3, LoaderCircle } from "lucide-react";
import { Layout } from "../components/Layout";
import { Button } from "../components/Button";
import { useAuth } from "../components/auth/AuthContext";
import {
  getActiveCheckInEvent,
  getGuestCheckInState,
  submitGuestCheckIn,
} from "../lib/rsvpRepository";
import { getInviteName, type CheckInEventType, type GuestCheckInState } from "../types/rsvp";

export function CheckInPage() {
  const [searchParams] = useSearchParams();
  const { session, signIn, signOut } = useAuth();

  const urlPassword = searchParams.get("password") || "";
  const urlEvent = searchParams.get("event");
  const requestedEvent: CheckInEventType | undefined =
    urlEvent === "dinner" || urlEvent === "ceremony" ? urlEvent : undefined;

  const [passwordInput, setPasswordInput] = useState(urlPassword);
  const [loading, setLoading] = useState(Boolean(urlPassword || session?.inviteGroupId));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [checkInState, setCheckInState] = useState<GuestCheckInState | null>(null);
  const [selectedGuestIds, setSelectedGuestIds] = useState<string[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [hasConfirmed, setHasConfirmed] = useState(false);

  const fetchAndApplyState = useCallback(
    async (credentials: { inviteGroupId?: string; invitePassword?: string; event?: CheckInEventType }) => {
      setLoading(true);
      setErrorMessage(null);

      try {
        const activeEvent = credentials.event ?? (await getActiveCheckInEvent());
        const state = await getGuestCheckInState({
          inviteGroupId: credentials.inviteGroupId,
          invitePassword: credentials.invitePassword,
          eventType: activeEvent,
        });

        setCheckInState(state);
        setSelectedGuestIds(state.checkedInGuestIds);
        setHasConfirmed(state.checkedInGuestIds.length > 0);
        setIsEditing(state.checkedInGuestIds.length === 0);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "Unable to load check-in details.");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;

    if (!urlPassword && !session?.inviteGroupId) {
      return;
    }

    const credentials = urlPassword
      ? { invitePassword: urlPassword, event: requestedEvent }
      : { inviteGroupId: session?.inviteGroupId || undefined, event: requestedEvent };

    void (async () => {
      try {
        const activeEvent = credentials.event ?? (await getActiveCheckInEvent());
        const state = await getGuestCheckInState({
          inviteGroupId: credentials.inviteGroupId,
          invitePassword: credentials.invitePassword,
          eventType: activeEvent,
        });

        if (!active) return;
        setCheckInState(state);
        setSelectedGuestIds(state.checkedInGuestIds);
        setHasConfirmed(state.checkedInGuestIds.length > 0);
        setIsEditing(state.checkedInGuestIds.length === 0);
      } catch (error) {
        if (!active) return;
        setErrorMessage(error instanceof Error ? error.message : "Unable to load check-in details.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [session?.inviteGroupId, urlPassword, requestedEvent]);

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = passwordInput.trim();
    if (!trimmed) {
      setErrorMessage("Please enter your invitation password.");
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      await signIn(trimmed).catch(() => {});
      await fetchAndApplyState({ invitePassword: trimmed, event: requestedEvent });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Invalid invitation password.");
      setLoading(false);
    }
  };

  const handleToggleAttendee = (guestId: string) => {
    setSelectedGuestIds((current) =>
      current.includes(guestId) ? current.filter((item) => item !== guestId) : [...current, guestId],
    );
  };

  const handleSelectAll = () => {
    if (!checkInState) return;
    setSelectedGuestIds(checkInState.attendees.map((a) => a.guestId));
  };

  const handleClearAll = () => {
    setSelectedGuestIds([]);
  };

  const handleSwitchEvent = async (event: CheckInEventType) => {
    if (!checkInState || checkInState.eventType === event) return;
    await fetchAndApplyState({
      inviteGroupId: checkInState.inviteGroup.id,
      event,
    });
  };

  const handleConfirmCheckIn = async () => {
    if (!checkInState || submitting || (!hasConfirmed && selectedGuestIds.length === 0)) return;

    setSubmitting(true);
    setErrorMessage(null);

    try {
      await submitGuestCheckIn({
        inviteGroupId: checkInState.inviteGroup.id,
        eventType: checkInState.eventType,
        checkedInGuestIds: selectedGuestIds,
      });

      setCheckInState((current) =>
        current
          ? {
              ...current,
              checkedInGuestIds: selectedGuestIds,
              attendees: current.attendees.map((attendee) => ({
                ...attendee,
                checkedIn: selectedGuestIds.includes(attendee.guestId),
              })),
            }
          : null,
      );

      const confirmed = selectedGuestIds.length > 0;
      setHasConfirmed(confirmed);
      setIsEditing(!confirmed);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to save check-in.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelEditing = () => {
    if (checkInState) {
      setSelectedGuestIds(checkInState.checkedInGuestIds);
    }
    setErrorMessage(null);
    setIsEditing(false);
  };

  const handleSignOutOtherGroup = () => {
    signOut();
    setCheckInState(null);
    setSelectedGuestIds([]);
    setHasConfirmed(false);
    setIsEditing(false);
    setPasswordInput("");
    setErrorMessage(null);
  };

  const isEligibleForBothEvents = useMemo(() => {
    if (!checkInState) return false;
    const { guests } = checkInState.inviteGroup;
    return guests.some((g) => g.churchInvited) && guests.some((g) => g.dinnerInvited);
  }, [checkInState]);

  return (
    <Layout showHeader={false}>
      <main className="section-shell flex min-h-[calc(100vh-200px)] flex-col items-center justify-center py-12">
        <div className="w-full max-w-lg">
          {!checkInState ? (
            <div className="relative rounded-xs border border-taupe/20 bg-ivory/60 p-6 shadow-xs before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10 sm:p-8">
              <div className="text-center">
                <span className="font-display text-xs uppercase tracking-[0.24em] text-taupe">
                  Yi Jia &amp; Rachel
                </span>
                <h1 className="mt-2 font-display text-3xl font-medium tracking-wide text-ink sm:text-4xl">
                  Wedding Check-In
                </h1>
                <p className="mt-2 text-base leading-relaxed text-ink/80">
                  Welcome! Please enter your invitation password to confirm your group&apos;s arrival.
                </p>
              </div>

              <form onSubmit={handlePasswordSubmit} className="mt-8 space-y-6">
                <div className="space-y-2">
                  <label
                    htmlFor="checkin-password"
                    className="block text-xs font-semibold uppercase tracking-[0.16em] text-taupe"
                  >
                    Invitation Password
                  </label>
                  <input
                    id="checkin-password"
                    type="text"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="e.g. rose-gold-1234"
                    autoComplete="off"
                    autoCapitalize="none"
                    autoFocus
                    className="h-11 w-full rounded-xs border border-taupe/30 bg-white px-4 font-mono text-base tracking-wider text-ink shadow-xs transition placeholder:text-taupe/50 focus:border-ink focus:outline-none"
                  />
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-xs border border-taupe/25 bg-white p-3 text-xs text-ink/90"
                  >
                    {errorMessage}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={loading}
                  variant="primary"
                  className="flex min-h-11 w-full items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]"
                >
                  {loading ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <>
                      Check-In
                      <ChevronRight size={16} />
                    </>
                  )}
                </Button>

                <div className="rounded-xs border border-taupe/15 bg-white/60 p-3 text-center text-xs text-taupe">
                  Found on your wedding invitation card or digital message.
                </div>
              </form>
            </div>
          ) : !isEditing && hasConfirmed ? (
            <div className="relative rounded-xs border border-taupe/20 bg-ivory/60 p-6 shadow-xs before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10 sm:p-8">
              <div className="text-center">
                <div className="mx-auto flex size-12 items-center justify-center rounded-xs bg-sage text-white shadow-xs">
                  <Check size={24} strokeWidth={2.5} />
                </div>

                <span className="mt-4 block font-display text-xs uppercase tracking-[0.24em] text-taupe">
                  {checkInState.eventType === "dinner" ? "Dinner" : "Church"}
                </span>

                <h1 className="mt-1 font-display text-3xl font-medium tracking-wide text-ink sm:text-4xl">
                  You&apos;re Checked In!
                </h1>

                <p className="mt-2 text-base leading-relaxed text-ink/80">
                  Welcome, <strong className="font-semibold text-ink">{getInviteName(checkInState.inviteGroup)}</strong>. Thank you for celebrating with us today!
                </p>
              </div>

              <div className="mt-6 divide-y divide-taupe/15 rounded-xs border border-taupe/20 bg-white">
                <div className="bg-cream/40 px-4 py-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">
                    Arrived Attendees ({selectedGuestIds.length} of {checkInState.attendees.length})
                  </span>
                </div>

                {checkInState.attendees.map((attendee) => {
                  const isArrived = selectedGuestIds.includes(attendee.guestId);
                  return (
                    <div
                      key={attendee.guestId}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-base"
                    >
                      <span className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className={isArrived ? "break-words font-medium text-ink" : "break-words text-taupe/70 line-through"}>
                          {attendee.name}
                        </span>
                        {attendee.isPlusOne ? (
                          <span className="shrink-0 rounded-xs border border-rose/30 bg-blush/30 px-2 py-0 text-xs font-semibold uppercase tracking-[0.12em] text-rose">
                            +1
                          </span>
                        ) : null}
                      </span>
                      {isArrived ? (
                        <span className="flex shrink-0 items-center gap-1 text-xs font-semibold uppercase tracking-[0.16em] text-sage">
                          <Check size={16} strokeWidth={2.5} />
                          Arrived
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs uppercase tracking-[0.16em] text-taupe/60">
                          Not arrived
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 flex flex-col gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  className="flex min-h-11 w-full items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]"
                  onClick={() => setIsEditing(true)}
                >
                  <Edit3 size={16} />
                  Edit Check-In
                </Button>

                {isEligibleForBothEvents && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="flex min-h-11 w-full items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]"
                    onClick={() =>
                      void handleSwitchEvent(
                        checkInState.eventType === "ceremony" ? "dinner" : "ceremony",
                      )
                    }
                  >
                    Switch to {checkInState.eventType === "ceremony" ? "Dinner" : "Church"}
                  </Button>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-taupe/15 pt-4 text-xs">
                  <button
                    type="button"
                    onClick={handleSignOutOtherGroup}
                    className="inline-flex min-h-11 cursor-pointer items-center text-taupe transition hover:text-ink hover:underline"
                  >
                    Check in another group
                  </button>

                  <Link
                    to="/"
                    className="inline-flex min-h-11 cursor-pointer items-center text-taupe transition hover:text-ink hover:underline"
                  >
                    View wedding details &rarr;
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative rounded-xs border border-taupe/20 bg-ivory/60 p-6 shadow-xs before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10 sm:p-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <span className="font-display text-xs uppercase tracking-[0.24em] text-taupe">
                    {checkInState.eventType === "dinner" ? "Dinner" : "Church"} Check-In
                  </span>
                  <h1 className="mt-1 break-words font-display text-2xl font-medium tracking-wide text-ink sm:text-3xl">
                    {getInviteName(checkInState.inviteGroup)}
                  </h1>
                </div>

                {isEligibleForBothEvents && (
                  <div
                    role="group"
                    aria-label="Event switch"
                    className="flex w-full shrink-0 rounded-xs border border-taupe/20 bg-white p-1 sm:w-auto"
                  >
                    <button
                      type="button"
                      aria-pressed={checkInState.eventType === "ceremony"}
                      onClick={() => void handleSwitchEvent("ceremony")}
                      className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xs px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition sm:flex-initial ${
                        checkInState.eventType === "ceremony"
                          ? "bg-sage text-white"
                          : "text-taupe hover:text-ink"
                      }`}
                    >
                      Church
                    </button>
                    <button
                      type="button"
                      aria-pressed={checkInState.eventType === "dinner"}
                      onClick={() => void handleSwitchEvent("dinner")}
                      className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xs px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition sm:flex-initial ${
                        checkInState.eventType === "dinner"
                          ? "bg-sage text-white"
                          : "text-taupe hover:text-ink"
                      }`}
                    >
                      Dinner
                    </button>
                  </div>
                )}
              </div>

              <p className="mt-2 text-base leading-relaxed text-ink/80">
                Please check the box for everyone in your party who has arrived:
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="uppercase tracking-[0.16em] text-taupe">
                  {selectedGuestIds.length} of {checkInState.attendees.length} selected
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="inline-flex min-h-11 cursor-pointer items-center px-2 text-ink/80 underline decoration-taupe/40 underline-offset-4 hover:text-ink"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="inline-flex min-h-11 cursor-pointer items-center px-2 text-taupe underline decoration-taupe/40 underline-offset-4 hover:text-ink"
                  >
                    Clear all
                  </button>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {checkInState.attendees.map((attendee) => {
                  const isChecked = selectedGuestIds.includes(attendee.guestId);
                  return (
                    <button
                      key={attendee.guestId}
                      type="button"
                      role="checkbox"
                      aria-checked={isChecked}
                      onClick={() => handleToggleAttendee(attendee.guestId)}
                      className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xs border p-4 text-left transition ${
                        isChecked
                          ? "border-sage/60 bg-white shadow-xs"
                          : "border-taupe/20 bg-white/70 hover:border-taupe/40 hover:bg-white"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex size-6 shrink-0 items-center justify-center rounded-xs border transition ${
                            isChecked
                              ? "border-sage bg-sage text-white shadow-xs"
                              : "border-taupe/40 bg-white"
                          }`}
                        >
                          {isChecked ? <Check size={16} strokeWidth={2.5} /> : null}
                        </span>
                        <span className="min-w-0 break-words text-base font-medium text-ink">
                          {attendee.name}
                        </span>
                        {attendee.isPlusOne ? (
                          <span className="shrink-0 rounded-xs border border-rose/30 bg-blush/30 px-2 py-0 text-xs font-semibold uppercase tracking-[0.12em] text-rose">
                            +1
                          </span>
                        ) : null}
                      </div>

                      {isChecked && (
                        <span className="shrink-0 text-xs font-semibold uppercase tracking-[0.16em] text-sage">
                          Arrived
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-4 rounded-xs border border-taupe/25 bg-white p-3 text-xs text-ink/90"
                >
                  {errorMessage}
                </div>
              )}

              <div className="mt-6 space-y-3">
                <Button
                  type="button"
                  variant="primary"
                  disabled={submitting || (!hasConfirmed && selectedGuestIds.length === 0)}
                  onClick={() => void handleConfirmCheckIn()}
                  className="flex min-h-11 w-full items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]"
                >
                  {submitting ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <>
                      Confirm Check-In ({selectedGuestIds.length})
                      <Check size={16} />
                    </>
                  )}
                </Button>

                {hasConfirmed && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleCancelEditing}
                    className="flex min-h-11 w-full items-center justify-center text-xs font-semibold uppercase tracking-[0.16em]"
                  >
                    Cancel Editing
                  </Button>
                )}

                <div className="pt-2 text-center text-xs text-taupe">
                  <button
                    type="button"
                    onClick={handleSignOutOtherGroup}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center px-3 text-taupe transition hover:text-ink hover:underline"
                  >
                    Check in another group
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </Layout>
  );
}
