import { test, expect } from "vitest";
import { example } from "../src/model";
import {
  worldTrips,
  reconcileHidden,
  visibleSelection,
} from "../src/visibility";

test("hide switches away, hiding all leaves an empty planner and unhiding restores it", () => {
  const a = example(),
    b = example(),
    trips = [a, b];
  expect(visibleSelection(trips, a.id, [b.id])).toBe(a.id);
  expect(visibleSelection(trips, a.id, [a.id])).toBe(b.id);
  expect(visibleSelection(trips, a.id, [a.id, b.id])).toBe("");
  expect(visibleSelection(trips, "", [a.id])).toBe(b.id);
});
test("hidden trips never appear in world routes, GPS or wrap including completed filter", () => {
  const sample = example(),
    a = { ...example(), sample: false, completed: true },
    b = { ...example(), sample: false };
  a.tracks = [
    {
      id: "gps",
      name: "Hike",
      parts: [
        [
          [1, 2],
          [3, 4],
        ],
      ],
    },
  ];
  for (const completed of [true, false]) {
    const selected = worldTrips([a, b, sample], [a.id], completed);
    expect(selected).toEqual(completed ? [] : [b]);
    expect(selected.flatMap((t) => t.tracks)).toEqual([]);
    expect(worldTrips([a, b, sample], [a.id, b.id], completed)).toEqual([]);
  }
  expect(worldTrips([sample], [sample.id], false)).toEqual([]);
  expect(worldTrips([a, b], [], true)).toEqual([a]);
});
test("offline visibility changes survive an older cloud response", () => {
  expect(reconcileHidden(["a", "b"], { a: false, c: true })).toEqual([
    "b",
    "c",
  ]);
  expect(reconcileHidden(["a"], { a: true })).toEqual(["a"]);
});
