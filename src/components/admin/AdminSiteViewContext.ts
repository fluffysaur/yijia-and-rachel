import { createContext, useContext } from "react";
import type { AccessRole } from "../../lib/access";
import type { GuestView } from "../../lib/adminView";
import { useAuth } from "../auth/AuthContext";

/** The guest version an admin is viewing; null for guests and on the dashboard. */
export const AdminSiteViewContext = createContext<GuestView | null>(null);

export function useAdminSiteView() {
    return useContext(AdminSiteViewContext);
}

/** The role to show the site for: the guest version an admin picked, otherwise the signed-in role. */
export function useViewRole(): AccessRole | null {
    const { role } = useAuth();
    const guestView = useAdminSiteView();
    return guestView ?? role;
}
