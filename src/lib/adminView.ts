/** Which guest's version of the site an admin is looking at: dinner guests are "full". */
export type GuestView = "full" | "lunch";

const guestViewStorageKey = "wedding-admin-guest-view";
const dashboardPathStorageKey = "wedding-admin-dashboard-path";

// Kept per browser tab, so a refresh holds its place. Blocked storage only loses that.
function read(key: string) {
    try {
        return sessionStorage.getItem(key);
    } catch {
        return null;
    }
}

function write(key: string, value: string) {
    try {
        sessionStorage.setItem(key, value);
    } catch {
        // A convenience only.
    }
}

export function readGuestView(): GuestView {
    return read(guestViewStorageKey) === "lunch" ? "lunch" : "full";
}

export function saveGuestView(view: GuestView) {
    write(guestViewStorageKey, view);
}

/** The dashboard tab the admin left, so the way back returns there. */
export function readDashboardPath() {
    const path = read(dashboardPathStorageKey);
    return path?.startsWith("/admin?") ? path : "/admin";
}

export function saveDashboardPath(search: string) {
    write(dashboardPathStorageKey, `/admin${search}`);
}
