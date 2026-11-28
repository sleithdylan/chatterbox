import { describe, expect, it } from "vitest";
import { parsePersonaData } from "./persona-data-schema";

const validData = {
  botName: "Echo",
  creatorName: "Alex",
  personalityDescription: "upbeat, curious, a little goofy",
  games: [{ game: "Example Game", description: "a game the group plays" }],
  friendGroup: ["Sam", "Jordan"],
  currentGrind: { game: "New Release", description: "the current obsession" },
};

/** Returns a copy of `validData` with the given field removed, for negative test cases. */
function withoutField(field: keyof typeof validData): Record<string, unknown> {
  const data: Record<string, unknown> = { ...validData };
  delete data[field];
  return data;
}

/** Fields the schema fills in with a default when not supplied. */
const DEFAULTED_FIELDS = { wakeWordAliases: [], twoTokenWakeWordAliases: [] };

describe("parsePersonaData", () => {
  it("returns the parsed object for valid data", () => {
    expect(parsePersonaData(validData)).toEqual({ ...validData, ...DEFAULTED_FIELDS });
  });

  it("returns the parsed object when the optional currentGrind is omitted", () => {
    const withoutCurrentGrind = withoutField("currentGrind");
    expect(parsePersonaData(withoutCurrentGrind)).toEqual({ ...withoutCurrentGrind, ...DEFAULTED_FIELDS });
  });

  it("throws a field-level error when botName is missing", () => {
    expect(() => parsePersonaData(withoutField("botName"))).toThrowError(/botName/);
  });

  it("throws a field-level error when creatorName is missing", () => {
    expect(() => parsePersonaData(withoutField("creatorName"))).toThrowError(/creatorName/);
  });

  it("throws a field-level error when games is missing", () => {
    expect(() => parsePersonaData(withoutField("games"))).toThrowError(/games/);
  });

  it("throws a field-level error when friendGroup is missing", () => {
    expect(() => parsePersonaData(withoutField("friendGroup"))).toThrowError(/friendGroup/);
  });

  it("throws a field-level error when games is present but empty", () => {
    expect(() => parsePersonaData({ ...validData, games: [] })).toThrowError(/games/);
  });

  it("throws a field-level error when a game entry is missing its description", () => {
    expect(() =>
      parsePersonaData({ ...validData, games: [{ game: "Example Game" }] }),
    ).toThrowError(/games\.0\.description/);
  });
});
