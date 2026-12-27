import { expect, test } from "vitest";
import {
  example,
  mergePlan,
  publishable,
  sharedTrip,
  validTrip,
} from "../src/model";
import { mergeTrip } from "../src/merge";

test("public activity notes survive sharing and editing while destination details stay private", () => {
  const trip = example();
  expect(validTrip(trip)).toBe(true);
  const stop = trip.stops[0];
  stop.note = "Private hotel reminder";
  stop.booking = "Booking ABC";
  stop.items[0].publicNote = "Meet outside.\nBring your ticket.";
  stop.items[2].publicNote = "Saved idea notes";
  const plan = JSON.parse(JSON.stringify(publishable(trip)));
  expect(JSON.stringify(plan)).not.toContain(stop.note);
  expect(JSON.stringify(plan)).not.toContain(stop.booking);
  const guest = sharedTrip(plan);
  expect(guest.stops[0].items).toEqual(stop.items);
  guest.stops[0].items[0].publicNote = "New meeting point";
  delete guest.stops[0].items[2].publicNote;
  const updated = mergePlan(trip, publishable(guest));
  expect(updated.stops[0].items[0].publicNote).toBe("New meeting point");
  expect(updated.stops[0].items[2].publicNote).toBeUndefined();
  expect(updated.stops[0].note).toBe(stop.note);
  expect(updated.stops[0].booking).toBe(stop.booking);
  plan.stops[0].items[0].publicNote = {};
  expect(validTrip(sharedTrip(plan))).toBe(false);
});

test("public notes merge with schedule edits and conflicting text needs a choice", () => {
  const base = example();
  const a = structuredClone(base),
    b = structuredClone(base);
  a.stops[0].items[0].publicNote = "North entrance";
  b.stops[0].items[0].time = "11:00";
  const { trip, differences } = mergeTrip(base, a, b);
  expect(differences).toEqual([]);
  expect(trip.stops[0].items[0]).toMatchObject({
    publicNote: "North entrance",
    time: "11:00",
  });
  b.stops[0].items[0].publicNote = "West entrance";
  const result = mergeTrip(base, a, b, [true]);
  expect(result.differences[0].label).toContain("Public notes");
  expect(result.trip.stops[0].items[0].publicNote).toBe("North entrance");
});
