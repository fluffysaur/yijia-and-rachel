/** Why a sign-in failed: the password was not accepted, or the site could not check it right now. */
export type SignInFailure = "invalid" | "unavailable";

export class SignInError extends Error {
    readonly kind: SignInFailure;

    constructor(kind: SignInFailure, message: string) {
        super(message);
        this.name = "SignInError";
        this.kind = kind;
    }
}

/** Where a sign-in came from. A personal invite link only ever signs in a guest. */
export type SignInSource = "form" | "link";
