import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "./Button";
import { NameFixButton, NameFixTag } from "./NameFixSheet";
import { FieldError } from "./rsvp/FieldError";
import { inputClass } from "./rsvp/fieldStyles";
import { AttendanceChoice, EventChoices, FoodFields, PersonHeading, PersonNameField } from "./rsvp/PersonFields";
import { ReplySummary } from "./rsvp/ReplySummary";
import {
    getInviteName,
    type InviteGroup,
    type InviteGuest,
    type RsvpDraft,
    type RsvpGuestDraft,
    type RsvpResponse,
} from "../types/rsvp";
import {
    findProblems,
    flowSteps,
    personLabels,
    stepForProblem,
    toFlowPerson,
    type FlowAnswer,
    type FlowStep,
    type ProblemField,
    type RsvpChoice,
} from "../lib/rsvpFlow";
import { normalizeDinnerMealOption, validateRsvpDraft } from "../lib/rsvpValidation";

const stepOrder: FlowStep[] = ["answer", "who", "parts", "food", "check"];

const stepTitles: Record<FlowStep, string> = {
    answer: "Will you join us?",
    who: "Will you join us?",
    parts: "Which parts can you join?",
    food: "Anything we should know about food?",
    check: "Check your reply",
};

const closedMessage = "The RSVP deadline has passed. Please contact us for changes. These answers have not been sent.";

function buildInitialChoices(
    inviteGroup: InviteGroup,
    initialRsvp: RsvpResponse | null,
): Record<string, RsvpChoice> {
    return Object.fromEntries(
        inviteGroup.guests.map((guest) => [
            guest.id,
            initialRsvp
                ? guest.churchAttending || guest.dinnerAttending
                    ? "accept"
                    : "decline"
                : "undecided",
        ]),
    );
}

function toAnswers(draft: RsvpDraft, choices: Record<string, RsvpChoice>): Record<string, FlowAnswer> {
    return Object.fromEntries(
        draft.guests.map((row) => [row.guestId, { ...row, choice: choices[row.guestId] ?? "undecided" }]),
    );
}

export function RsvpForm({
    inviteGroup,
    initialRsvp = null,
    onSubmit,
    submitting,
    submitLabel = "Submit RSVP",
    submitError,
    closed = false,
    closedFallback,
    dinnerNote,
    onSuggestNameFix,
}: {
    inviteGroup: InviteGroup;
    initialRsvp?: RsvpResponse | null;
    onSubmit: (draft: RsvpDraft) => Promise<void>;
    submitting: boolean;
    submitLabel?: string;
    /** Why the last send failed; shown by the button. */
    submitError?: string | null;
    /** RSVPs have closed: anything already typed stays on screen but cannot be sent. */
    closed?: boolean;
    /** Shown instead of the form when RSVPs have closed and nothing was typed. */
    closedFallback?: ReactNode;
    // Dinner guidance comes from the signed-in session, not the bundle.
    dinnerNote?: string;
    /** Sends a guest's suggested name fix; rejects when it could not be saved. Hides the pencil when left out. */
    onSuggestNameFix?: (guestId: string, suggestedName: string) => Promise<string>;
}) {
    const hasDinnerInvite = inviteGroup.guests.some((guest) => guest.dinnerInvited);

    const initialDraft = useMemo<RsvpDraft>(() => {
        const named = inviteGroup.guests.filter((guest) => !guest.isPlusOne);
        return {
            inviteGroupId: inviteGroup.id,
            responderName: initialRsvp?.responderName ?? (named.length === 1 ? named[0].name : ""),
            generalNotes: initialRsvp?.generalNotes ?? "",
            guests: inviteGroup.guests.map((guest) => ({
                guestId: guest.id,
                customName: guest.isPlusOne ? guest.customName ?? "" : "",
                churchAttending: initialRsvp ? guest.churchAttending : false,
                dinnerAttending: initialRsvp ? guest.dinnerAttending : false,
                dinnerMeal: normalizeDinnerMealOption(guest.dinnerMeal),
                dietaryPreference: initialRsvp ? guest.dietaryPreference : "",
            })),
        };
    }, [initialRsvp, inviteGroup]);

    const [draft, setDraft] = useState<RsvpDraft>(initialDraft);
    const [choices, setChoices] = useState<Record<string, RsvpChoice>>(() =>
        buildInitialChoices(inviteGroup, initialRsvp),
    );
    // A saved reply opens on the check step; a new one at the first question.
    const [step, setStep] = useState<FlowStep>(() =>
        initialRsvp
            ? "check"
            : flowSteps(
                  inviteGroup.guests.map(toFlowPerson),
                  toAnswers(initialDraft, buildInitialChoices(inviteGroup, initialRsvp)),
              )[0],
    );
    /** Steps whose missing answers are pointed out. */
    const [flagged, setFlagged] = useState<FlowStep[]>([]);
    const [otherErrors, setOtherErrors] = useState<string[]>([]);
    const [touched, setTouched] = useState(false);
    // Fixes sent from this form (guestId -> suggested name), on top of any already pending on the invite.
    const [sentFixes, setSentFixes] = useState<Record<string, string>>({});
    const [focusRequest, setFocusRequest] = useState<{ target: "heading" | "invalid" } | null>(null);
    const formRef = useRef<HTMLFormElement>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const responderId = useId();
    const responderErrorId = useId();

    useEffect(() => {
        if (!focusRequest) return;
        if (focusRequest.target === "heading") {
            headingRef.current?.focus({ preventScroll: true });
            formRef.current?.scrollIntoView?.({ block: "start" });
            return;
        }
        formRef.current?.querySelector<HTMLElement>("[data-invalid]")?.focus();
    }, [focusRequest]);

    const people = inviteGroup.guests.map(toFlowPerson);
    const answers = toAnswers(draft, choices);
    const labels = personLabels(people, answers);
    const problems = findProblems(people, answers, draft.responderName);
    const neededSteps = flowSteps(people, answers);
    // The step on screen stays counted even once its answers leave it nothing more to ask.
    const steps = stepOrder.filter((id) => id === step || neededSteps.includes(id));
    const stepIndex = steps.indexOf(step);
    const single = steps[0] === "answer";

    const problemFor = (field: ProblemField, personId: string | null = null) =>
        flagged.includes(step)
            ? problems.find((problem) => problem.field === field && problem.personId === personId)?.message
            : undefined;
    const problemsOn = (id: FlowStep) => problems.filter((problem) => stepForProblem(steps, problem) === id);

    const changed = () => {
        setTouched(true);
        setOtherErrors([]);
    };

    const updateDraft = (changes: Partial<RsvpDraft>) => {
        changed();
        setDraft((current) => ({ ...current, ...changes }));
    };

    const updateGuestDraft = (guestId: string, changes: Partial<RsvpGuestDraft>) => {
        changed();
        setDraft((current) => ({
            ...current,
            guests: current.guests.map((row) =>
                row.guestId === guestId ? { ...row, ...changes } : row,
            ),
        }));
    };

    const handleChoiceChange = (guest: InviteGuest, nextChoice: Exclude<RsvpChoice, "undecided">) => {
        setChoices((current) => ({ ...current, [guest.id]: nextChoice }));

        if (nextChoice === "decline") {
            updateGuestDraft(guest.id, {
                churchAttending: false,
                dinnerAttending: false,
            });
            return;
        }

        changed();

        const currentGuestDraft = draft.guests.find((row) => row.guestId === guest.id);
        if (
            currentGuestDraft &&
            !currentGuestDraft.churchAttending &&
            !currentGuestDraft.dinnerAttending
        ) {
            updateGuestDraft(guest.id, {
                churchAttending: guest.churchInvited,
                dinnerAttending: guest.dinnerInvited,
            });
        }
    };

    const goTo = (next: FlowStep) => {
        setStep(next);
        setFocusRequest({ target: "heading" });
    };

    const next = () => {
        if (problemsOn(step).some((problem) => problem.field !== "responder")) {
            setFlagged((current) => [...current, step]);
            setFocusRequest({ target: "invalid" });
            return;
        }
        goTo(steps[stepIndex + 1]);
    };

    const handleSubmit = (event: FormEvent) => {
        // The name-fix form is portalled out of this one, but React still bubbles its submit here.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (step !== "check" || closed || submitting) return;
        setTouched(true);

        if (problems.length > 0) {
            const first = stepOrder.find((id) => problemsOn(id).length > 0) ?? "check";
            setFlagged(stepOrder.filter((id) => problemsOn(id).length > 0));
            setStep(first);
            setFocusRequest({ target: "invalid" });
            return;
        }

        // The saved-data rules have the last word, worded with the names on screen.
        const { errors } = validateRsvpDraft(
            {
                ...inviteGroup,
                guests: inviteGroup.guests.map((guest) => ({ ...guest, name: labels[guest.id].inText, customName: null })),
            },
            draft,
        );
        setOtherErrors([...new Set(errors)]);
        if (errors.length === 0) {
            void onSubmit(draft);
        }
    };

    // Enter in a text box must not send or skip ahead.
    const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
        const target = event.target as HTMLElement;
        if (event.key === "Enter" && target.tagName === "INPUT" && target.closest("form") === event.currentTarget) {
            event.preventDefault();
        }
    };

    if (closed && !touched) {
        return <>{closedFallback}</>;
    }

    const rows = inviteGroup.guests.flatMap((guest, index) => {
        const guestDraft = draft.guests.find((row) => row.guestId === guest.id);
        return guestDraft ? [{ guest, guestDraft, person: people[index], name: labels[guest.id].label }] : [];
    });
    type Row = (typeof rows)[number];

    const heading = ({ guest, person, name }: Row) => {
        // Main guests only: a +1's name is already theirs to type.
        const canFixName = Boolean(onSuggestNameFix) && !guest.isPlusOne && (step === "who" || step === "answer");
        const pendingFix = sentFixes[guest.id] ?? guest.suggestedName ?? null;
        return (
            <PersonHeading
                name={name}
                slot={person.slot}
                note={pendingFix && !guest.isPlusOne ? <NameFixTag name={pendingFix} /> : null}
                action={
                    canFixName ? (
                        <span className="shrink-0">
                            <NameFixButton
                                guestName={guest.name}
                                pendingName={pendingFix}
                                onSend={async (suggested) => {
                                    const saved = (await onSuggestNameFix?.(guest.id, suggested)) ?? suggested;
                                    setSentFixes((current) => ({ ...current, [guest.id]: saved }));
                                }}
                            />
                        </span>
                    ) : null
                }
            />
        );
    };

    const choice = (row: Row, large = false) => (
        <AttendanceChoice
            name={row.name}
            value={choices[row.guest.id] ?? "undecided"}
            onChange={(value) => handleChoiceChange(row.guest, value)}
            error={problemFor("choice", row.guest.id)}
            large={large}
        />
    );

    const events = ({ guest, guestDraft, name }: Row) => (
        <EventChoices
            name={name}
            churchInvited={guest.churchInvited}
            dinnerInvited={guest.dinnerInvited}
            churchAttending={guestDraft.churchAttending}
            dinnerAttending={guestDraft.dinnerAttending}
            onChange={(changes) => updateGuestDraft(guest.id, changes)}
            error={problemFor("events", guest.id)}
        />
    );

    const nameField = ({ guest, guestDraft, person }: Row) =>
        person.slot !== "guest" && (guestDraft.churchAttending || guestDraft.dinnerAttending) ? (
            <PersonNameField
                slot={person.slot}
                value={guestDraft.customName}
                onChange={(customName) => updateGuestDraft(guest.id, { customName })}
                error={problemFor("name", guest.id)}
            />
        ) : null;

    const food = ({ guest, guestDraft }: Row) => (
        <FoodFields
            id={guest.id}
            dinner={guestDraft.dinnerAttending}
            meal={guestDraft.dinnerMeal}
            onMealChange={(dinnerMeal) => updateGuestDraft(guest.id, { dinnerMeal })}
            dietaryPreference={guestDraft.dietaryPreference}
            onDietaryChange={(dietaryPreference) => updateGuestDraft(guest.id, { dietaryPreference })}
        />
    );

    const list = (items: Row[], content: (row: Row) => ReactNode) => (
        <div className="divide-y divide-taupe/20 border-y border-taupe/20">
            {items.map((row) => (
                <div key={row.guest.id} role="group" aria-label={row.name} className="py-4">
                    {content(row)}
                </div>
            ))}
        </div>
    );

    const intro = (
        <p className="text-center text-base leading-relaxed text-ink/80">
            Let us know who can attend each portion of our celebration.
            {hasDinnerInvite
                ? dinnerNote
                    ? ` ${dinnerNote}`
                    : ""
                : " This invite is for the church ceremony and lunch buffet."}
        </p>
    );

    const isScript = step === "who" || step === "answer";
    // Once closed, everything typed is shown together on the check step.
    const screen: FlowStep = closed ? "check" : step;

    return (
        <form
            ref={formRef}
            noValidate
            className="mx-auto max-w-xl scroll-mt-24 space-y-4"
            onSubmit={handleSubmit}
            onKeyDown={handleKeyDown}
        >
            {closed ? null : (
                <div>
                    <div className="flex gap-1" aria-hidden="true">
                        {steps.map((id, index) => (
                            <span key={id} className={`h-0.5 flex-1 ${index <= stepIndex ? "bg-olive" : "bg-taupe/20"}`} />
                        ))}
                    </div>
                    <p className="mt-1 text-base text-taupe">
                        Step {stepIndex + 1} of {steps.length}
                    </p>
                </div>
            )}

            {screen === "check" && initialRsvp ? (
                <div>
                    <p className="text-label uppercase tracking-[0.16em] text-apricot">Edit RSVP for</p>
                    <p className="font-display text-xl break-words text-ink">{getInviteName(inviteGroup)}</p>
                </div>
            ) : null}

            {closed ? (
                <p role="alert" className="rounded-xs border border-plum/30 bg-bloom-blush p-3 text-small text-plum">
                    {closedMessage}
                </p>
            ) : (
                <h2
                    ref={headingRef}
                    tabIndex={-1}
                    className={
                        isScript
                            ? "text-center font-script text-5xl leading-tight text-olive-mid focus:outline-none"
                            : "font-display text-2xl text-olive focus:outline-none"
                    }
                >
                    {stepTitles[step]}
                </h2>
            )}

            {screen === "answer" ? (
                <>
                    {intro}
                    {list(rows, (row) => (
                        <>
                            {heading(row)}
                            {choice(row, true)}
                            {choices[row.guest.id] === "accept" ? (
                                <>
                                    {events(row)}
                                    {row.guestDraft.churchAttending || row.guestDraft.dinnerAttending ? food(row) : null}
                                </>
                            ) : null}
                        </>
                    ))}
                </>
            ) : null}

            {screen === "who" ? (
                <>
                    {intro}
                    {list(rows, (row) => (
                        <>
                            {heading(row)}
                            {choice(row)}
                        </>
                    ))}
                </>
            ) : null}

            {screen === "parts"
                ? list(
                      rows.filter((row) => choices[row.guest.id] === "accept"),
                      (row) => (
                          <>
                              {heading(row)}
                              {events(row)}
                              {nameField(row)}
                          </>
                      ),
                  )
                : null}

            {screen === "food"
                ? list(
                      rows.filter((row) => row.guestDraft.churchAttending || row.guestDraft.dinnerAttending),
                      (row) => (
                          <>
                              {heading(row)}
                              {food(row)}
                          </>
                      ),
                  )
                : null}

            {screen === "check" ? (
                <>
                    <ReplySummary
                        people={rows.map(({ guest, guestDraft, person, name }) => ({
                            ...guestDraft,
                            id: guest.id,
                            name,
                            slot: person.slot,
                            choice: choices[guest.id] ?? "undecided",
                        }))}
                        onChange={closed ? undefined : () => goTo(single ? "answer" : "who")}
                    />
                    <div>
                        <label htmlFor={responderId} className="text-label font-medium text-ink">
                            Responder name
                        </label>
                        <input
                            id={responderId}
                            className={inputClass}
                            value={draft.responderName}
                            readOnly={closed}
                            onChange={(event) => updateDraft({ responderName: event.target.value })}
                            placeholder="Your name"
                            aria-invalid={problemFor("responder") ? true : undefined}
                            aria-describedby={problemFor("responder") ? responderErrorId : undefined}
                            data-invalid={problemFor("responder") ? true : undefined}
                        />
                        <FieldError id={responderErrorId} message={closed ? undefined : problemFor("responder")} />
                    </div>
                    <label className="block">
                        <span className="text-label font-medium text-ink">Remarks</span>
                        <textarea
                            className={`${inputClass} min-h-24`}
                            value={draft.generalNotes}
                            readOnly={closed}
                            onChange={(event) => updateDraft({ generalNotes: event.target.value })}
                            placeholder="Anything else we should know?"
                        />
                    </label>
                </>
            ) : null}

            {closed ? null : (
                <div className="space-y-2 pt-2">
                    {screen === "check" && (submitError || otherErrors.length > 0) ? (
                        <div role="alert" className="rounded-xs border border-plum/30 bg-bloom-blush p-3 text-small text-plum">
                            {[...(submitError ? [submitError] : []), ...otherErrors].map((error) => (
                                <p key={error}>{error}</p>
                            ))}
                        </div>
                    ) : null}
                    <div className="grid gap-2">
                        {/* Keyed apart, so the click on Next never lands on a reused Submit button. */}
                        {screen === "check" ? (
                            <Button key="send" type="submit" disabled={submitting}>
                                {submitting ? "Saving..." : submitLabel}
                            </Button>
                        ) : (
                            <Button key="next" type="button" onClick={next}>
                                Next
                            </Button>
                        )}
                        {stepIndex > 0 ? (
                            <Button type="button" variant="ghost" onClick={() => goTo(steps[stepIndex - 1])}>
                                Back
                            </Button>
                        ) : null}
                    </div>
                </div>
            )}
        </form>
    );
}
