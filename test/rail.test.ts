import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  example,
  lengthKm,
  publishable,
  sharedTrip,
  updateRoute,
  timeInZone,
  dateAt,
} from "../src/model";
import { railway } from "../src/rail";
import { decode } from "../src/services";
const graph = railway(
  JSON.parse(readFileSync("public/data/rail.json", "utf8")),
);
describe("Itinerary", () => {
  it("follows rail lines on both sample connections", () => {
    const t = example();
    for (const i of [1, 2]) {
      const path = graph(t.stops[i - 1].xy, t.stops[i].xy)!;
      expect(path.length).toBeGreaterThan(25);
      expect(lengthKm(path)).toBeGreaterThan(150);
      expect(lengthKm(path)).toBeLessThan(450);
    }
  });
  it("does not make up rail lines outside coverage", () =>
    expect(graph([0, 0], [2, 3])).toBeUndefined());
  it("handles calendar and DST changes", () => {
    expect(dateAt("2027-03-27", 2)).toBe("2027-03-29");
    expect(timeInZone("2027-03-28T10:00", "Europe/Paris")).toBe(
      "2027-03-28T08:00:00.000Z",
    );
  });
  it("strips private details and preserves selected photos", () => {
    const t = example();
    t.stops[0].note = "SECRET note";
    t.stops[0].booking = "SECRET code";
    t.tracks = [{ id: "a", name: "SECRET recording", parts: [] }];
    t.entries = [
      {
        id: "f",
        text: "SECRET notes",
        date: "",
        stop: "Paris",
        photos: [
          { id: "q", src: "SECRET photo", shared: false },
          { id: "p", src: "shared", shared: true },
        ],
      },
    ];
    const p = publishable(t);
    expect(JSON.stringify(p)).not.toContain("SECRET");
    expect(sharedTrip(p).entries[0].photos[0].src).toBe("shared");
  });
  it("clears stale tickets after reordering", () => {
    const t = example();
    t.stops[1].journey = {
      start: "",
      end: "",
      mode: "Train",
      lines: [],
      path: [],
      stops: [],
      summary: "TGV",
      minutes: 20,
    };
    expect(updateRoute(t, t.stops.slice(1)).stops[0].journey).toBeUndefined();
  });
  it("decodes transit paths", () =>
    expect(decode({ points: "_p~iF~ps|U", precision: 5 })).toEqual([
      [-120.2, 38.5],
    ]));
});
