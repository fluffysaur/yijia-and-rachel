import { describe, expect, it } from "vitest";
import * as browser from "../../../src/lib/kidsNames.ts";
import * as server from "./kidsNames.js";

// The editor and the Notion sync must split, join and assign kids' names the same way.
describe.each([["browser", browser], ["server", server]])("kids' names (%s)", (_name, lib) => {
  it("splits and joins a comma-separated list", () => {
    expect(lib.parseKidsNames(" Millie,Lexi  Tan ,, ")).toEqual(["Millie", "Lexi Tan"]);
    expect(lib.parseKidsNames(undefined)).toEqual([]);
    expect(lib.formatKidsNames(["Millie", null, "Tan, Lexi"])).toBe("Millie, Tan Lexi");
  });

  it("keeps each named child on their slot and fills the rest in order", () => {
    expect(lib.assignKidsNames([null, null], ["Millie", "Lexi"])).toEqual(["Millie", "Lexi"]);
    expect(lib.assignKidsNames(["Millie", "Lexi"], ["Lexi", "Noah"])).toEqual(["Noah", "Lexi"]);
    expect(lib.assignKidsNames(["millie", "Lexi"], ["Millie"])).toEqual(["Millie", null]);
    expect(lib.assignKidsNames(["Jo", "Jo"], ["Jo", "Jo", "Extra"])).toEqual(["Jo", "Jo"]);
  });
});
