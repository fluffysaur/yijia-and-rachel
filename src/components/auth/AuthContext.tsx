import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  accessSessionStorageKey,
  clearAccessSession,
  readAccessSession,
  saveAccessSession,
  type AccessRole,
  type AccessSession,
} from "../../lib/access";
import { createDemoSessionForPassword } from "../../lib/rsvpRepository";
import { SignInError, type SignInSource } from "../../lib/signInError";
import { isDemoMode } from "../../lib/supabase";

type AuthContextValue = {
  session: AccessSession | null;
  role: AccessRole | null;
  token: string | null;
  signIn: (password: string, options?: { via?: SignInSource }) => Promise<AccessSession>;
  signOut: () => void;
  /** Switch to a session the server has just handed out, e.g. a guest's own after a general reply. */
  adoptSession: (session: AccessSession) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function requestSession(password: string, via: SignInSource): Promise<AccessSession> {
  // Lets a general link reopen the reply this device already sent through it.
  const current = via === "link" ? readAccessSession() : null;
  let response: Response;
  try {
    response = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(current?.inviteGroupId ? { Authorization: `Bearer ${current.token}` } : {}),
      },
      body: JSON.stringify(via === "link" ? { password, via } : { password }),
    });
  } catch {
    throw new SignInError("unavailable", "We couldn't reach the site. Check your connection and try again.");
  }
  const payload = (await response.json().catch(() => null)) as
    | {
          role: AccessRole;
          expiresAt: number;
          token: string;
          inviteGroupId?: string | null;
          generalInviteId?: string;
          error?: string;
      }
    | null;

  if (!response.ok || !payload?.token) {
    const kind = response.status === 401 ? "invalid" : "unavailable";
    throw new SignInError(kind, payload?.error || (kind === "invalid" ? "Invalid password." : "Sign-in is temporarily unavailable."));
  }

  return {
    role: payload.role,
    expiresAt: payload.expiresAt,
    token: payload.token,
    inviteGroupId: payload.inviteGroupId ?? null,
    ...(payload.generalInviteId ? { generalInviteId: payload.generalInviteId } : {}),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AccessSession | null>(() => readAccessSession());

  useEffect(() => {
    if (!session) return;

    const timeoutId = window.setTimeout(() => {
      clearAccessSession();
      setSession(null);
    }, Math.max(0, session.expiresAt - Date.now()));

    return () => window.clearTimeout(timeoutId);
  }, [session]);

  // Keep tabs in sync: sign-in or sign-out in one tab is reflected in the others.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== accessSessionStorageKey) return;
      setSession(readAccessSession());
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const signIn = useCallback(async (password: string, options?: { via?: SignInSource }) => {
    const via = options?.via ?? "form";
    let nextSession: AccessSession;

    if (isDemoMode()) {
      const demoSession = createDemoSessionForPassword(password);
      nextSession = demoSession ?? await requestSession(password, via);
    } else {
      nextSession = await requestSession(password, via);
    }

    // Invite links are for guests only (the server enforces this too).
    if (via === "link" && nextSession.role === "admin") {
      throw new SignInError("invalid", "Invalid password.");
    }

    saveAccessSession(nextSession);
    setSession(nextSession);
    return nextSession;
  }, []);

  const adoptSession = useCallback((nextSession: AccessSession) => {
    saveAccessSession(nextSession);
    setSession(nextSession);
  }, []);

  const signOut = useCallback(() => {
    clearAccessSession();
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      role: session?.role ?? null,
      token: session?.token ?? null,
      signIn,
      signOut,
      adoptSession,
    }),
    [session, signIn, signOut, adoptSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return value;
}
