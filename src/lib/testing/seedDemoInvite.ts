import { demoInviteGroups } from "../../data/demo";
import type { InviteGroup, InviteGuest } from "../../types/rsvp";
import { demoInviteGroupsStorageKey, listAdminInvites } from "../rsvpRepository";

type SeedGuest = Pick<InviteGuest, "name" | "churchInvited" | "dinnerInvited"> & Partial<InviteGuest>;

/** Add an invite to the demo store. The app itself only gets invites from the Notion sync. */
export async function seedDemoInvite(input: {
  groupName: string;
  invitePassword: string;
  guests: SeedGuest[];
}): Promise<InviteGroup> {
  const id = crypto.randomUUID();
  const stored = localStorage.getItem(demoInviteGroupsStorageKey);
  const invites: unknown[] = stored ? JSON.parse(stored) : demoInviteGroups;
  const guests = input.guests.map((guest) => ({ id: crypto.randomUUID(), ...guest }));
  localStorage.setItem(demoInviteGroupsStorageKey, JSON.stringify([...invites, { ...input, id, guests }]));

  const seeded = (await listAdminInvites()).find((invite) => invite.id === id);
  if (!seeded) throw new Error("The demo invite was not stored.");
  return seeded;
}
