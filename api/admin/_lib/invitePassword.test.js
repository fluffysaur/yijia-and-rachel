import { describe, expect, it, vi } from "vitest";
import * as server from "./invitePassword.js";
import * as client from "../../../src/lib/invitePassword.ts";

describe("invitePassword (server) and client parity", () => {
  it("keeps the 128-word list identical between server and client", () => {
    expect(server.invitePasswordWords).toHaveLength(128);
    expect(server.invitePasswordWords).toEqual([...client.invitePasswordWords]);
  });

  it("keeps slug formatting identical between server and client", () => {
    const names = [
      "Marcus Lee",
      "José Álvarez",
      "Dr. Tan, Jr.",
      "O'Connor",
      "Jean-Luc Picard",
      "Ah Gong Lim",
      "陈伟明",
      "1234",
      "---",
      "",
      "  María-José  ",
    ];
    for (const name of names) {
      expect(server.formatInviteNameSlug(name)).toBe(client.formatInviteNameSlug(name));
    }
  });

  it("keeps password normalization identical between server and client", () => {
    const inputs = [
      "marcus-lee-maple",
      "Marcus Lee Maple",
      "marcusleemaple",
      "  MARCUS - lee   MAPLE  ",
      "---",
      "",
    ];
    for (const input of inputs) {
      expect(server.normalizeInvitePassword(input)).toBe(client.normalizeInvitePassword(input));
    }
  });

  it("keeps password generation identical between server and client", () => {
    const spy = vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
      array[0] = 42;
      return array;
    });
    expect(server.createInvitePassword("Marcus Lee")).toBe(client.createInvitePassword("Marcus Lee"));
    expect(server.createInvitePassword("陈伟明")).toBe(client.createInvitePassword("陈伟明"));

    const serverTaken = new Set();
    const clientTaken = new Set();
    expect(server.createUniquePasswordForName("Marcus Lee", serverTaken)).toBe(
      client.createUniquePasswordForName("Marcus Lee", clientTaken),
    );
    spy.mockRestore();
  });

  it("generates unique passwords for duplicate names and more than 128 same-name guests", () => {
    const taken = new Set(["marcusleemaple"]);
    const generated = Array.from({ length: 135 }, () => server.createUniquePasswordForName("Marcus Lee", taken));
    expect(generated.every((value) => value !== "marcus-lee-maple")).toBe(true);
    expect(new Set(generated.map(server.normalizeInvitePassword)).size).toBe(135);
  });
});
