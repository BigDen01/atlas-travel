import { test, expect } from "vitest";
import {
  example,
  updateRoute,
  toStop,
  uid,
  publishable,
  sharedTrip,
} from "../src/model";
import { mergeTrip } from "../src/merge";
const fixture = () => {
  const base = example(),
    local = structuredClone(base),
    shared = structuredClone(base);
  return {
    base,
    local,
    shared,
    merge: (...choices: boolean[]) => mergeTrip(base, local, shared, choices),
  };
};
test("different fields of the same activity and a second stop", () => {
  const { local, shared, merge } = fixture();
  local.stops[0].items[0].time = "13:30";
  shared.stops[0].items[0].name = "Picnic";
  shared.stops[1].nights = 3;
  const { trip, differences } = merge();
  expect(differences).toEqual([]);
  expect(trip.stops[0].items[0]).toMatchObject({
    name: "Picnic",
    time: "13:30",
  });
  expect(trip.stops[1].nights).toBe(3);
});
test("same-field choices retain unrelated edits and private fields", () => {
  const { local, shared, merge } = fixture();
  local.stops[1].note = "Private";
  shared.stops[2].nights = 4;
  local.title = "Alps";
  shared.title = "Mountains";
  local.date = "2027-05-11";
  shared.date = "2027-05-22";
  expect(merge().differences).toHaveLength(2);
  const { trip } = merge(true, false);
  expect(trip.title).toBe(local.title);
  expect(trip.date).toBe(shared.date);
  expect(trip.stops[2].nights).toBe(4);
  expect(trip.stops[1].note).toBe("Private");
  expect(JSON.stringify(sharedTrip(publishable(trip)))).not.toContain(
    "Private",
  );
});
test("concurrent inserts and retried requests do not duplicate stops or activities", () => {
  const { base, local, shared, merge } = fixture();
  for (const side of [local, shared]) {
    side.stops.push(toStop({ name: "A", xy: [2, 4], country: "France" }));
    side.stops[0].items.push({ id: uid(), time: "", name: "Cafe", day: 0 });
  }
  const { trip, differences } = merge();
  expect(differences).toHaveLength(0);
  expect(trip.stops).toHaveLength(5);
  expect(trip.stops[0].items).toHaveLength(5);
  expect(mergeTrip(base, local, trip).trip).toEqual(trip);
});
test("edit vs delete is explicit, with other additions kept", () => {
  const { local, shared, merge } = fixture();
  local.stops[0].items[0].name = "Dinner";
  shared.stops.shift();
  shared.title = "Next trip";
  expect(merge().differences).toHaveLength(1);
  expect(merge(false).trip.stops).toEqual(shared.stops);
  expect(merge(true).trip.stops[0].items[0].name).toBe("Dinner");
  expect(merge(true).trip.title).toBe("Next trip");
});
test("a move keeps edits by ID and clears a journey with the wrong origin", () => {
  const { base, local, shared } = fixture();
  local.stops[2].name = "Amsterdam Central";
  local.stops[2].journey = {
    mode: "Train",
    path: [],
    lines: [],
    stops: [],
    minutes: 5,
    start: "",
    end: "",
    summary: "Train",
  };
  const moved = updateRoute(shared, [
    shared.stops[1],
    shared.stops[0],
    shared.stops[2],
  ]);
  const result = mergeTrip(base, local, moved);
  expect(result.trip.stops.map((s) => s.id)).toEqual(
    moved.stops.map((s) => s.id),
  );
  expect(result.trip.stops[2].journey).toBeUndefined();
  expect(result.trip.stops[2].name).toBe(local.stops[2].name);
});
test("two incompatible moves prompt for the order", () => {
  const { local, shared, merge } = fixture();
  local.stops.reverse();
  shared.stops.push(shared.stops.shift()!);
  expect(merge().differences[0].label).toBe("Stop order");
  expect(merge(true).trip.stops).toEqual(local.stops);
  expect(merge(false).trip.stops).toEqual(shared.stops);
});
