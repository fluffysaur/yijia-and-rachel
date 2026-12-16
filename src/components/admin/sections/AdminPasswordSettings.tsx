import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "../../Button";
import { AdminInlineStatus } from "../AdminInlineStatus";
import { regenerateInvitePasswords } from "../../../lib/rsvpRepository";

export function AdminPasswordSettings({ onRegenerated }: { onRegenerated?: () => void }) {
    const [confirming, setConfirming] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ variant: "success" | "error"; text: string } | null>(null);

    const regenerate = async () => {
        setSaving(true);
        setMessage(null);
        try {
            const { updated } = await regenerateInvitePasswords();
            setMessage({
                variant: "success",
                text: `Regenerated ${updated} invite password${updated === 1 ? "" : "s"}.`,
            });
            onRegenerated?.();
        } catch (error) {
            setMessage({
                variant: "error",
                text: error instanceof Error ? error.message : "Unable to regenerate invite passwords.",
            });
        } finally {
            setSaving(false);
            setConfirming(false);
        }
    };

    return (
        <section
            id="settings"
            className="scroll-mt-24 rounded-xs border border-taupe/15 bg-white/95 p-6 shadow-xs"
        >
            <h2 className="font-display text-3xl text-ink">Invite Passwords</h2>
            <p className="mt-1 text-base leading-relaxed text-ink/80">
                Each invite signs in with its own password, which also decides whether dinner details are shown.
                Regenerating gives every invite a new random password; any password already sent stops working.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
                {confirming ? (
                    <>
                        <Button
                            type="button"
                            onClick={() => void regenerate()}
                            disabled={saving}
                        >
                            <RefreshCw size={16} />
                            {saving ? "Regenerating..." : "Yes, regenerate all"}
                        </Button>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setConfirming(false)}
                            disabled={saving}
                        >
                            Cancel
                        </Button>
                    </>
                ) : (
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                            setMessage(null);
                            setConfirming(true);
                        }}
                    >
                        <RefreshCw size={16} />
                        Regenerate all passwords
                    </Button>
                )}
                {message ? <AdminInlineStatus variant={message.variant}>{message.text}</AdminInlineStatus> : null}
            </div>
        </section>
    );
}
