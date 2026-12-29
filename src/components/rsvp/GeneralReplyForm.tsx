// The reply to a general invite link (#174), one question at a time. Unlike the RSVP form it has no
// guest list to start from: the guest adds their own people within the link's rules.
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { siteConfig } from "../../content/siteConfig";
import {
    buildReply,
    canJoin,
    childrenAllowed,
    childrenNote,
    formLabels,
    hasTicks,
    linkEvents,
    maxChildAge,
    maxChildren,
    newPerson,
    predictRequests,
    problemsOn,
    savedPeople,
    shortEventNames,
    type FormPerson,
    type FormProblem,
    type FormStep,
    type Prediction,
} from "../../lib/generalReplyForm";
import type { GeneralEventKey, GeneralReply, GuestGeneralInvite } from "../../types/generalInvite";
import type { InviteGroup, RsvpResponse } from "../../types/rsvp";
import { Button } from "../Button";
import { FieldError } from "./FieldError";
import { inputClass, legendClass } from "./fieldStyles";
import { FoodFields, PersonHeading, PersonNameField } from "./PersonFields";
import { ReplySummary } from "./ReplySummary";
import { StepProgress } from "./StepProgress";

const comingSteps: FormStep[] = ["join", "who", "parts", "food", "check"];
const notComingSteps: FormStep[] = ["join", "name"];

const stepTitles: Record<FormStep, string> = {
    join: "Will you join us?",
    who: "Who’s coming?",
    parts: "Which parts can you join?",
    food: "Anything we should know about food?",
    check: "Check your reply",
    name: "Who should we say it’s from?",
};

const blockedMessages = {
    closed: "This invite link is closed. Please contact us if you'd like to join.",
    deadline: "The RSVP deadline has passed. Please contact us for changes.",
};

const columnNames: Record<GeneralEventKey, string> = { church: "Lunch", dinner: "Dinner" };
const headings = { self: "You", adult: "Your guest", child: "Child" };

/** "Lunch, dinner requested": what a person asked for, and which of it waits for the couple. */
function eventsText(person: FormPerson, rules: GuestGeneralInvite, requested: GeneralEventKey[]) {
    const parts = linkEvents(rules).flatMap((event) => {
        const name = shortEventNames[event];
        const declined = (event === "church" ? person.saved?.churchRequest : person.saved?.dinnerRequest) === "declined";
        if (declined) return [`unable to host at ${name}`];
        if (!person[event] || !canJoin(rules, person, event)) return [];
        return [requested.includes(event) ? `${name} requested` : name];
    });
    const text = parts.join(", ") || "Not coming";
    return text[0].toUpperCase() + text.slice(1);
}

function seatNotes(rules: GuestGeneralInvite, people: FormPerson[], prediction: Prediction) {
    return linkEvents(rules).flatMap((event) => {
        const name = shortEventNames[event];
        const attending = event === "church" ? "churchAttending" : "dinnerAttending";
        const couldAsk = people.some((person) => !person.saved?.[attending] && canJoin(rules, person, event));
        if (prediction.free[event] === 0 && couldAsk) {
            return [`${name[0].toUpperCase()}${name.slice(1)} is full for now. Tick it to ask, and we’ll confirm if seats open.`];
        }
        return prediction.short.includes(event)
            ? [`There aren’t enough ${name} seats left for everyone, so your party will be a request. We’ll confirm if seats open.`]
            : [];
    });
}

export function GeneralReplyForm({
    rules,
    inviteGroup,
    rsvp = null,
    deadlineLabel,
    sending,
    sendError,
    blocked,
    blockedFallback,
    onSend,
}: {
    rules: GuestGeneralInvite;
    /** The saved reply when changing one; left out for a new reply. */
    inviteGroup?: InviteGroup;
    rsvp?: RsvpResponse | null;
    /** "1 May 2027", or null when there is no deadline. */
    deadlineLabel: string | null;
    sending: boolean;
    /** Why the last send failed. */
    sendError: string | null;
    /** Nothing can be sent any more; what was typed stays on screen. */
    blocked: "closed" | "deadline" | null;
    /** Shown instead of the message when blocked before anything was typed. */
    blockedFallback?: ReactNode;
    onSend: (reply: GeneralReply) => void;
}) {
    const editing = Boolean(inviteGroup);
    // Everyone on the saved reply, kept as they were: their seats count even once they are removed here.
    const [onReply] = useState<FormPerson[]>(() => (inviteGroup ? savedPeople(inviteGroup) : []));
    const [people, setPeople] = useState<FormPerson[]>(() =>
        editing ? onReply : [newPerson(rules, "self", "new-0")],
    );
    const [coming, setComing] = useState<boolean | null>(() => (editing ? onReply.some(hasTicks) : null));
    const [removedGuestIds, setRemovedGuestIds] = useState<string[]>([]);
    const [mobile, setMobile] = useState("");
    const [note, setNote] = useState(rsvp?.generalNotes ?? "");
    const [step, setStep] = useState<FormStep>("join");
    /** Steps whose missing answers are pointed out. */
    const [flagged, setFlagged] = useState<FormStep[]>([]);
    const [touched, setTouched] = useState(false);
    // Why the guest has not been able to send, until they change something.
    const [showError, setShowError] = useState(true);
    const [focusRequest, setFocusRequest] = useState<{ target: "heading" | "invalid" } | null>(null);
    const nextKey = useRef(1);
    const formRef = useRef<HTMLFormElement>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const mobileId = useId();
    const mobileErrorId = useId();

    useEffect(() => {
        if (!focusRequest) return;
        if (focusRequest.target === "heading") {
            headingRef.current?.focus({ preventScroll: true });
            formRef.current?.scrollIntoView?.({ block: "start" });
            return;
        }
        formRef.current?.querySelector<HTMLElement>("[data-invalid]")?.focus();
    }, [focusRequest]);

    const steps = coming === false ? notComingSteps : comingSteps;
    const stepIndex = Math.max(0, steps.indexOf(step));
    const labels = formLabels(people);
    const prediction = predictRequests(rules, people, onReply);
    // On a "Can't make it" only the first person's name counts.
    const shownPeople = coming === false ? people.slice(0, 1) : people;
    const problems: FormProblem[] = flagged.includes(step) ? problemsOn(step, rules, people, mobile) : [];
    const problemFor = (field: FormProblem["field"], key: string) =>
        problems.find((problem) => problem.field === field && problem.key === key)?.message;

    const changed = () => {
        setTouched(true);
        setShowError(false);
    };
    const update = (key: string, changes: Partial<FormPerson>) => {
        changed();
        setPeople((current) => current.map((person) => (person.key === key ? { ...person, ...changes } : person)));
    };
    const add = (kind: "adult" | "child") => {
        changed();
        const person = newPerson(rules, kind, `new-${nextKey.current++}`);
        // Adults are listed before children.
        setPeople((current) => {
            const at = kind === "adult" ? current.findIndex((other) => other.kind === "child") : -1;
            return at < 0 ? [...current, person] : [...current.slice(0, at), person, ...current.slice(at)];
        });
    };
    const remove = (person: FormPerson) => {
        changed();
        if (person.saved) setRemovedGuestIds((current) => [...current, person.key]);
        setPeople((current) => current.filter((other) => other.key !== person.key));
        setFocusRequest({ target: "heading" });
    };

    const goTo = (next: FormStep) => {
        setStep(next);
        setFocusRequest({ target: "heading" });
    };

    const join = (answer: boolean) => {
        changed();
        setComing(answer);
        // Someone who had declined starts from the usual ticks again.
        if (answer && !people.some(hasTicks)) {
            setPeople((current) =>
                current.map((person) => ({
                    ...person,
                    church: canJoin(rules, person, "church"),
                    dinner: person.kind !== "child" && canJoin(rules, person, "dinner"),
                })),
            );
        }
        goTo(answer ? "who" : "name");
    };

    const next = () => {
        if (problemsOn(step, rules, people, mobile).length > 0) {
            setFlagged((current) => [...current, step]);
            setFocusRequest({ target: "invalid" });
            return;
        }
        goTo(steps[stepIndex + 1]);
    };

    const isLast = step === "check" || step === "name";

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!isLast || blocked || sending || coming === null) return;
        setTouched(true);

        const missing = steps.filter((id) => problemsOn(id, rules, people, mobile).length > 0);
        if (missing.length > 0) {
            setFlagged(missing);
            setStep(missing[0]);
            setFocusRequest({ target: "invalid" });
            return;
        }
        setShowError(true);
        onSend(buildReply(rules, { coming, people, removedGuestIds, mobile, note }, editing));
    };

    // Enter in a text box must not send or skip ahead.
    const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
        if (event.key === "Enter" && (event.target as HTMLElement).tagName === "INPUT") event.preventDefault();
    };

    if (blocked && !touched) {
        return (
            <>
                {blockedFallback ?? (
                    <p
                        role="alert"
                        className="mx-auto max-w-xl rounded-xs border border-plum/30 bg-bloom-blush p-5 text-base leading-relaxed text-plum"
                    >
                        {blockedMessages[blocked]}
                    </p>
                )}
            </>
        );
    }

    const nameField = (person: FormPerson) => (
        <PersonNameField
            slot={person.kind === "self" ? "guest" : person.kind === "child" ? "child" : "plus_one"}
            label={person.kind === "self" ? "Your full name" : person.kind === "child" ? "Child’s name" : "Guest’s full name"}
            autoComplete={person.kind === "self" ? "name" : "off"}
            // The server keeps the main guest's name once a reply is saved.
            readOnly={Boolean(blocked) || (person.kind === "self" && Boolean(person.saved))}
            value={person.name}
            onChange={(name) => update(person.key, { name })}
            error={problemFor("name", person.key)}
        />
    );

    const noteField = (
        <label className="block">
            <span className="text-base text-ink">
                A note for us <span className="text-taupe">(optional)</span>
            </span>
            <textarea
                className={`${inputClass} min-h-24`}
                value={note}
                maxLength={2000}
                readOnly={Boolean(blocked)}
                onChange={(event) => {
                    changed();
                    setNote(event.target.value);
                }}
            />
        </label>
    );

    const whoStep = () => {
        const adults = people.filter((person) => person.kind === "adult").length;
        const children = people.filter((person) => person.kind === "child").length;
        const canAddAdult = adults < rules.extraAdults;
        const childrenWelcome = childrenAllowed(rules);
        const canAddChild = childrenWelcome && children < maxChildren;
        const guests = rules.extraAdults === 1 ? "one guest" : `up to ${rules.extraAdults} guests`;
        const limit = canAddAdult
            ? `You can bring ${guests}${childrenWelcome ? ", and children under 12" : ""}.`
            : "Coming with more adults? Please contact us.";
        return (
            <>
                <div className="divide-y divide-taupe/20 border-y border-taupe/20">
                    {people.map((person) => (
                        <div key={person.key} role="group" aria-label={labels[person.key]} className="py-4">
                            {person.kind !== "self" ? (
                                <PersonHeading
                                    name={headings[person.kind]}
                                    slot="guest"
                                    action={
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            className="shrink-0 px-2"
                                            aria-label={`Remove ${labels[person.key]}`}
                                            onClick={() => remove(person)}
                                        >
                                            Remove
                                        </Button>
                                    }
                                />
                            ) : null}
                            {nameField(person)}
                            {person.kind === "self" ? (
                                <div className="mt-3">
                                    <label htmlFor={mobileId} className={legendClass}>
                                        Mobile number (optional)
                                    </label>
                                    <input
                                        id={mobileId}
                                        type="tel"
                                        autoComplete="tel"
                                        className={inputClass}
                                        value={mobile}
                                        onChange={(event) => {
                                            changed();
                                            setMobile(event.target.value);
                                        }}
                                        aria-invalid={problemFor("mobile", person.key) ? true : undefined}
                                        aria-describedby={problemFor("mobile", person.key) ? mobileErrorId : undefined}
                                        data-invalid={problemFor("mobile", person.key) ? true : undefined}
                                    />
                                    {editing ? (
                                        <p className="mt-1 text-base text-taupe">
                                            Leave empty to keep the number you gave us.
                                        </p>
                                    ) : null}
                                    <FieldError id={mobileErrorId} message={problemFor("mobile", person.key)} />
                                </div>
                            ) : null}
                            {person.kind === "child" ? (
                                <AgeField
                                    value={person.age}
                                    onChange={(age) => update(person.key, { age })}
                                    error={problemFor("age", person.key)}
                                />
                            ) : null}
                        </div>
                    ))}
                </div>
                {canAddAdult || canAddChild ? (
                    <div className="grid grid-flow-col auto-cols-fr gap-2">
                        {canAddAdult ? (
                            <Button type="button" variant="secondary" className="px-3" onClick={() => add("adult")}>
                                Add guest
                            </Button>
                        ) : null}
                        {canAddChild ? (
                            <Button type="button" variant="secondary" className="px-3" onClick={() => add("child")}>
                                Add child
                            </Button>
                        ) : null}
                    </div>
                ) : null}
                <p className="text-base leading-relaxed text-taupe">
                    {limit}
                    {childrenWelcome ? "" : " Children can’t be added to this invitation."}
                </p>
            </>
        );
    };

    const partsStep = () => {
        const events = linkEvents(rules);
        const columns = events.length > 1 ? "grid-cols-[minmax(0,1fr)_4rem_4rem]" : "grid-cols-[minmax(0,1fr)_4rem]";
        // A child the couple have already answered has nothing left to be told.
        const unanswered = (person: FormPerson) =>
            person.saved?.churchRequest !== "declined" && person.saved?.dinnerRequest !== "declined";
        const children = people.some((person) => person.kind === "child" && unanswered(person))
            ? childrenNote(rules)
            : null;
        const notes = seatNotes(rules, people, prediction);
        return (
            <>
                <div>
                    <div className={`grid ${columns} text-base text-taupe`} aria-hidden="true">
                        <span />
                        {events.map((event) => (
                            <span key={event} className="text-center">
                                {columnNames[event]}
                            </span>
                        ))}
                    </div>
                    {people.map((person) => {
                        const label = labels[person.key];
                        const asking = prediction.requested[person.key].map((event) => shortEventNames[event]);
                        const request = asking.join(" and ");
                        const declined = events.filter(
                            (event) =>
                                (event === "church" ? person.saved?.churchRequest : person.saved?.dinnerRequest) ===
                                "declined",
                        );
                        const error = problemFor("events", person.key);
                        return (
                            <div
                                key={person.key}
                                role="group"
                                aria-label={label}
                                className={`grid ${columns} min-h-16 items-center border-t border-taupe/20 py-2 last:border-b`}
                            >
                                <div className="min-w-0">
                                    <p className="font-display text-xl break-words text-ink">{label}</p>
                                    {request ? (
                                        <p className="text-base text-apricot">
                                            {request[0].toUpperCase() + request.slice(1)} on request
                                        </p>
                                    ) : null}
                                    {declined.length ? (
                                        <p className="text-base text-plum">
                                            Unable to host at {declined.map((event) => shortEventNames[event]).join(" and ")}
                                        </p>
                                    ) : null}
                                    <FieldError message={error} />
                                </div>
                                {events.map((event) =>
                                    canJoin(rules, person, event) ? (
                                        <label
                                            key={event}
                                            className="flex size-11 cursor-pointer items-center justify-center justify-self-center"
                                        >
                                            <input
                                                type="checkbox"
                                                className="size-5 accent-olive"
                                                aria-label={`${label}, ${shortEventNames[event]}`}
                                                checked={person[event]}
                                                data-invalid={error ? true : undefined}
                                                onChange={(change) => update(person.key, { [event]: change.target.checked })}
                                            />
                                        </label>
                                    ) : (
                                        <span key={event} className="justify-self-center text-taupe">
                                            <span aria-hidden="true">–</span>
                                            <span className="sr-only">
                                                {label} can’t join {shortEventNames[event]}
                                            </span>
                                        </span>
                                    ),
                                )}
                            </div>
                        );
                    })}
                </div>
                {notes.map((text) => (
                    <p key={text} className="rounded-xs border border-apricot/30 bg-butter p-3 text-base leading-relaxed text-ink">
                        {text}
                    </p>
                ))}
                {children ? (
                    <p
                        className={
                            children.asks
                                ? "rounded-xs border border-apricot/30 bg-butter p-3 text-base leading-relaxed text-ink"
                                : "text-base leading-relaxed text-taupe"
                        }
                    >
                        {children.text}
                    </p>
                ) : null}
            </>
        );
    };

    const foodStep = () => (
        <div className="divide-y divide-taupe/20 border-y border-taupe/20">
            {people.filter(hasTicks).map((person) => (
                <div key={person.key} role="group" aria-label={labels[person.key]} className="py-4">
                    <PersonHeading name={labels[person.key]} slot="guest" />
                    <FoodFields
                        id={person.key}
                        dinner={person.dinner && canJoin(rules, person, "dinner")}
                        meal={person.meal}
                        onMealChange={(meal) => update(person.key, { meal })}
                        dietaryPreference={person.diet}
                        onDietaryChange={(diet) => update(person.key, { diet })}
                    />
                </div>
            ))}
        </div>
    );

    const summary = (
        <ReplySummary
            people={shownPeople.map((person) => ({
                id: person.key,
                name: labels[person.key],
                slot: "guest",
                choice: coming ? "accept" : "decline",
                churchAttending: person.church && canJoin(rules, person, "church"),
                dinnerAttending: person.dinner && canJoin(rules, person, "dinner"),
                dinnerMeal: person.meal,
                dietaryPreference: person.diet,
                eventsText: coming ? eventsText(person, rules, prediction.requested[person.key]) : "Can’t make it",
            }))}
        />
    );

    const alert =
        showError && sendError
            ? sendError
            : problems.length || (isLast && flagged.some((id) => problemsOn(id, rules, people, mobile).length))
              ? "Some details are missing. They’re marked above."
              : null;

    return (
        <form
            ref={formRef}
            noValidate
            className="mx-auto max-w-xl scroll-mt-24 space-y-4"
            onSubmit={handleSubmit}
            onKeyDown={handleKeyDown}
        >
            {blocked ? (
                <>
                    <p role="alert" className="rounded-xs border border-plum/30 bg-bloom-blush p-3 text-small text-plum">
                        {blockedMessages[blocked]} These answers have not been sent.
                    </p>
                    {summary}
                    {noteField}
                </>
            ) : (
                <>
                    <StepProgress step={stepIndex + 1} total={steps.length} />
                    <h2
                        ref={headingRef}
                        tabIndex={-1}
                        className={
                            step === "join"
                                ? "text-center font-script text-5xl leading-tight text-olive-mid focus:outline-none"
                                : "font-display text-2xl text-olive focus:outline-none"
                        }
                    >
                        {stepTitles[step]}
                    </h2>

                    {step === "join" ? (
                        <>
                            <p className="text-center text-base leading-relaxed text-ink/80">
                                {siteConfig.couple.weekdayLabel}, {siteConfig.couple.dateLabel}.
                                {deadlineLabel ? ` Please reply by ${deadlineLabel}.` : ""}
                            </p>
                            <div className="grid gap-3 pt-2">
                                {([true, false] as const).map((answer) => (
                                    <Button
                                        key={String(answer)}
                                        type="button"
                                        variant={coming === answer ? "primary" : "secondary"}
                                        aria-pressed={coming === answer}
                                        className="min-h-16"
                                        onClick={() => join(answer)}
                                    >
                                        {answer ? "Yes, I’m coming" : "Sorry, I can’t make it"}
                                    </Button>
                                ))}
                            </div>
                        </>
                    ) : null}
                    {step === "name" ? (
                        <>
                            {nameField(people[0])}
                            {noteField}
                        </>
                    ) : null}
                    {step === "who" ? whoStep() : null}
                    {step === "parts" ? partsStep() : null}
                    {step === "food" ? foodStep() : null}
                    {step === "check" ? (
                        <>
                            {summary}
                            {noteField}
                        </>
                    ) : null}

                    {step === "join" ? null : (
                        <div className="space-y-2 pt-2">
                            {alert ? (
                                <p role="alert" className="rounded-xs border border-plum/30 bg-bloom-blush p-3 text-small text-plum">
                                    {alert}
                                </p>
                            ) : null}
                            <div className="grid gap-2">
                                {/* Keyed apart, so the click on Next never lands on a reused Submit button. */}
                                {isLast ? (
                                    <Button key="send" type="submit" disabled={sending}>
                                        {sending ? "Sending" : "Send reply"}
                                    </Button>
                                ) : (
                                    <Button key="next" type="button" onClick={next}>
                                        Next
                                    </Button>
                                )}
                                <Button type="button" variant="ghost" disabled={sending} onClick={() => goTo(steps[stepIndex - 1])}>
                                    Back
                                </Button>
                            </div>
                        </div>
                    )}
                </>
            )}
        </form>
    );
}

function AgeField({ value, onChange, error }: { value: string; onChange: (value: string) => void; error?: string }) {
    const errorId = useId();
    return (
        <div className="mt-3">
            <label className="block">
                <span className={legendClass}>Age</span>
                <span className="relative mt-2 block">
                    <select
                        className="min-h-11 w-full appearance-none rounded-xs border border-olive/50 bg-white py-2 pl-3 pr-10 text-ink focus:border-ink focus:outline-none"
                        value={value}
                        onChange={(event) => onChange(event.target.value)}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? errorId : undefined}
                        data-invalid={error ? true : undefined}
                    >
                        <option value="">Choose</option>
                        {Array.from({ length: maxChildAge + 1 }, (_, age) => (
                            <option key={age} value={String(age)}>
                                {age || "Under 1"}
                            </option>
                        ))}
                    </select>
                    <ChevronDown
                        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink"
                        size={16}
                        aria-hidden="true"
                    />
                </span>
            </label>
            <FieldError id={errorId} message={error} />
        </div>
    );
}
