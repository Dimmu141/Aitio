import { describe, expect, it } from "vitest";
import { firstOn, MIN_SOON, soonDates, whenDates, windowDates } from "./when";

// Helsinki is UTC+3 until 25 Oct 2026.
const at = (iso: string) => new Date(iso);

describe("whenDates", () => {
  it("names today and tomorrow by the Helsinki calendar, not UTC", () => {
    const lateSunday = at("2026-10-18T22:30:00Z"); // Monday 01:30 in Helsinki
    expect([...whenDates("today", lateSunday)]).toEqual(["2026-10-19"]);
    expect([...whenDates("tomorrow", lateSunday)]).toEqual(["2026-10-20"]);
  });

  it("covers seven days from today", () => {
    expect([...whenDates("week", at("2026-10-18T09:00:00Z"))]).toEqual([
      "2026-10-18", "2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24",
    ]);
  });

  it.each([
    ["2026-10-19T09:00:00Z", ["2026-10-23", "2026-10-24", "2026-10-25"]], // Monday: the coming weekend
    ["2026-10-23T09:00:00Z", ["2026-10-23", "2026-10-24", "2026-10-25"]], // Friday
    ["2026-10-24T09:00:00Z", ["2026-10-24", "2026-10-25"]], // Saturday: what's left
    ["2026-10-25T09:00:00Z", ["2026-10-25"]], // Sunday
  ])("weekend seen on %s", (asOf, dates) => {
    expect([...whenDates("weekend", at(asOf))]).toEqual(dates);
  });
});

describe("whenDates soon, the front page's default", () => {
  it.each([
    ["2026-10-19T09:00:00Z", 7], // Monday: on to Sunday, early-week stages are often dark
    ["2026-10-21T09:00:00Z", 5], // Wednesday: to Sunday
    ["2026-10-22T09:00:00Z", 2], // Thursday: today and tomorrow
    ["2026-10-25T09:00:00Z", 2], // Sunday
  ])("on %s covers %i days", (asOf, days) => {
    expect(whenDates("soon", at(asOf)).size).toBe(days);
  });

  it("all covers the whole two-week window", () => {
    expect(whenDates("all", at("2026-10-19T09:00:00Z")).size).toBe(15);
  });
});

describe("firstOn", () => {
  it("picks the first performance on a covered date", () => {
    const performances = [at("2026-10-19T16:00:00Z"), at("2026-10-23T16:00:00Z"), at("2026-10-24T11:00:00Z")];
    expect(firstOn(performances, new Set(["2026-10-23", "2026-10-24"]))).toEqual(at("2026-10-23T16:00:00Z"));
    expect(firstOn(performances, new Set(["2026-10-21"]))).toBeNull();
  });
});

describe("soonDates", () => {
  const tuesday = at("2026-12-22T08:00:00Z"); // "soon" is Tuesday to Sunday
  const evening = (date: string) => at(`${date}T16:00:00Z`);

  it("keeps the usual days when they have enough", () => {
    const shows = Array.from({ length: MIN_SOON }, () => [evening("2026-12-23"), evening("2026-12-30")]);
    expect([...soonDates(shows, tuesday)]).toEqual([...whenDates("soon", tuesday)]);
  });

  it("runs on over dark holidays until there is something to show", () => {
    const shows = [[evening("2026-12-23")], ...Array.from({ length: 8 }, () => [evening("2026-12-29"), evening("2026-12-31")])];
    expect([...soonDates(shows, tuesday)].at(-1)).toBe("2026-12-29");
  });

  it("counts different shows, not every night of the same one", () => {
    const nightly = windowDates(tuesday).map(evening);
    const later = Array.from({ length: MIN_SOON }, () => [evening("2026-12-30")]);
    expect([...soonDates([nightly, ...later], tuesday)].at(-1)).toBe("2026-12-30");
  });

  it("stops at the end of the window when there is little left", () => {
    expect([...soonDates([[evening("2026-12-23")]], tuesday)]).toEqual(windowDates(tuesday));
  });
});

describe("whenDates for one day", () => {
  it("is that day alone", () => {
    expect([...whenDates("2026-12-29", at("2026-12-22T08:00:00Z"))]).toEqual(["2026-12-29"]);
  });
});
