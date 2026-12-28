import { useState, type FormEvent, type ReactNode } from "react";
import { createGeneralInvite, setGeneralInviteClosed, updateGeneralInvite } from "../../../lib/generalInvites";
import { defaultLinkMessage, type OverviewLink } from "../../../lib/linksTab";
import type { ChildrenRule } from "../../../types/generalInvite";
import { Button } from "../../Button";
import { controlHeightClass, controlPadYClass } from "../controlStyles";
import { AdminSheet } from "./AdminSheet";
import type { GeneralLinks } from "./useGeneralLinks";

const inputClass = `mt-1 w-full rounded-xs border border-taupe/20 bg-white px-3 text-base text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${controlPadYClass}`;
const controlClass = `${inputClass} ${controlHeightClass}`;

const childRules: { value: ChildrenRule; label: string }[] = [
    { value: "welcome", label: "Welcome" },
    { value: "ask", label: "Ask us first" },
    { value: "adults_only", label: "Adults only" },
];

/** Category choices that aren't a category's own name. */
const sameAsName = "\u0000name";
const noCategory = "\u0000none";

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <label className="mt-4 block text-base text-ink">
            <span className="block">{label}</span>
            {children}
        </label>
    );
}

function ChildrenSelect({ label, value, onChange }: { label: string; value: ChildrenRule; onChange: (value: ChildrenRule) => void }) {
    return (
        <Field label={label}>
            <select className={controlClass} value={value} onChange={(event) => onChange(event.target.value as ChildrenRule)}>
                {childRules.map((rule) => (
                    <option key={rule.value} value={rule.value}>
                        {rule.label}
                    </option>
                ))}
            </select>
        </Field>
    );
}

/** Empty is no limit; anything but a whole number is refused. */
const parseLimit = (value: string) => (value.trim() === "" ? null : /^\d+$/.test(value.trim()) ? Number(value) : NaN);

/** Create a general link, or change, close or reopen one. */
export function LinkEditSheet({
    link,
    categories,
    links,
    onClose,
}: {
    /** Null for a new link. */
    link: OverviewLink | null;
    categories: string[];
    links: GeneralLinks;
    onClose: () => void;
}) {
    const [name, setName] = useState(link?.name ?? "");
    const [category, setCategory] = useState(() => {
        if (!link || link.category === link.name) return sameAsName;
        return link.category ?? noCategory;
    });
    const [includesDinner, setIncludesDinner] = useState(link?.includesDinner ?? false);
    const [extraAdults, setExtraAdults] = useState(link?.extraAdults ?? 1);
    const [churchChildren, setChurchChildren] = useState<ChildrenRule>(link?.churchChildren ?? "welcome");
    const [dinnerChildren, setDinnerChildren] = useState<ChildrenRule>(link?.dinnerChildren ?? "ask");
    const [churchLimit, setChurchLimit] = useState(String(link?.churchSeatLimit ?? ""));
    const [dinnerLimit, setDinnerLimit] = useState(String(link?.dinnerSeatLimit ?? ""));
    const [message, setMessage] = useState(() => link?.message || defaultLinkMessage(links.rsvpDeadline));
    const [error, setError] = useState<string | null>(null);

    const categoryOptions = [...new Set([...categories, ...(link?.category ? [link.category] : [])])];
    const extraOptions = [...new Set([0, 1, 2, 3, 4, extraAdults])].sort((a, b) => a - b);

    const finish = async (change: () => Promise<unknown>, done: string) => {
        setError(null);
        const failure = await links.run(change);
        if (failure === undefined) return;
        if (failure) {
            setError(failure);
            return;
        }
        links.setToast({ message: done });
        onClose();
    };

    const save = (event: FormEvent) => {
        event.preventDefault();
        const churchSeatLimit = parseLimit(churchLimit);
        const dinnerSeatLimit = includesDinner ? parseLimit(dinnerLimit) : null;
        if (!name.trim()) return setError("A link needs a name.");
        if (Number.isNaN(churchSeatLimit) || Number.isNaN(dinnerSeatLimit)) {
            return setError("A seat limit must be a whole number, or empty for no limit.");
        }
        const input = {
            name,
            category: category === sameAsName ? name.trim() : category === noCategory ? null : category,
            includesDinner,
            extraAdults,
            churchChildren,
            dinnerChildren,
            churchSeatLimit,
            dinnerSeatLimit,
            message,
        };
        void finish(
            () => (link ? updateGeneralInvite(link.id, input) : createGeneralInvite(input)),
            link ? "Saved" : "Link created",
        );
    };

    return (
        <AdminSheet title={link ? "Edit link" : "New link"} onClose={onClose} closeDisabled={links.busy}>
            <form onSubmit={save} noValidate>
                <Field label="Name (only you see this)">
                    <input
                        className={controlClass}
                        value={name}
                        maxLength={120}
                        placeholder="Uncle Lim’s friends"
                        onChange={(event) => setName(event.target.value)}
                    />
                </Field>
                <Field label="Category for new invites">
                    <select className={controlClass} value={category} onChange={(event) => setCategory(event.target.value)}>
                        <option value={sameAsName}>Same as the link name</option>
                        {category === noCategory ? <option value={noCategory}>No category</option> : null}
                        {categoryOptions.map((option) => (
                            <option key={option} value={option}>
                                {option}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field label="Invited to">
                    <select
                        className={controlClass}
                        value={includesDinner ? "dinner" : "church"}
                        onChange={(event) => setIncludesDinner(event.target.value === "dinner")}
                    >
                        <option value="church">Church and lunch</option>
                        <option value="dinner">Church, lunch and dinner</option>
                    </select>
                </Field>
                <Field label="Extra adults per reply">
                    <select
                        className={controlClass}
                        value={extraAdults}
                        onChange={(event) => setExtraAdults(Number(event.target.value))}
                    >
                        {extraOptions.map((count) => (
                            <option key={count} value={count}>
                                {count === 0 ? "None" : count}
                            </option>
                        ))}
                    </select>
                </Field>
                <div className="grid grid-cols-2 gap-2">
                    <ChildrenSelect label="Children at lunch" value={churchChildren} onChange={setChurchChildren} />
                    {includesDinner ? (
                        <ChildrenSelect label="Children at dinner" value={dinnerChildren} onChange={setDinnerChildren} />
                    ) : null}
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <Field label="Lunch seats">
                        <input
                            className={controlClass}
                            inputMode="numeric"
                            placeholder="No limit"
                            value={churchLimit}
                            onChange={(event) => setChurchLimit(event.target.value)}
                        />
                    </Field>
                    {includesDinner ? (
                        <Field label="Dinner seats">
                            <input
                                className={controlClass}
                                inputMode="numeric"
                                placeholder="No limit"
                                value={dinnerLimit}
                                onChange={(event) => setDinnerLimit(event.target.value)}
                            />
                        </Field>
                    ) : null}
                </div>
                <Field label="Message to forward">
                    <textarea
                        className={`${inputClass} min-h-32 resize-y`}
                        value={message}
                        maxLength={4000}
                        onChange={(event) => setMessage(event.target.value)}
                    />
                </Field>
                <p className="mt-1 text-base text-ink/70">{"{link}"} becomes this link when you copy the message.</p>
                {error ? (
                    <p role="alert" className="mt-4 rounded-xs border border-plum/20 bg-bloom-blush px-4 py-3 text-base text-plum">
                        {error}
                    </p>
                ) : null}
                <Button type="submit" className="mt-4 w-full" disabled={links.busy}>
                    {link ? "Save" : "Create link"}
                </Button>
            </form>
            {link ? (
                <Button
                    variant="secondary"
                    className="mt-2 w-full"
                    disabled={links.busy}
                    onClick={() =>
                        void finish(
                            () => setGeneralInviteClosed(link.id, !link.closedAt),
                            link.closedAt ? "Link reopened" : "Link closed",
                        )
                    }
                >
                    {link.closedAt ? "Reopen link" : "Close link"}
                </Button>
            ) : null}
        </AdminSheet>
    );
}
