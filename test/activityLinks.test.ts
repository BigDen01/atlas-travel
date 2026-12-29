import { expect, test } from "vitest";
import {
  activityLinks,
  activityUrl,
  example,
  mergePlan,
  publishable,
  sharedTrip,
  validTrip,
} from "../src/model";
import { mergeTrip } from "../src/merge";

const links = [
  "https://museum.example/",
  "https://tickets.example/visit?day=1&adult=2#times",
];

test("activity links support public websites and preserve ticket parameters", () => {
  expect(activityUrl(" museum.example ")?.href).toBe(links[0]);
  expect(activityUrl(links[1])?.href).toBe(links[1]);
  expect(activityUrl("http://museum.example/tour")?.href).toBe(
    "http://museum.example/tour",
  );
  for (const value of [
    "javascript:alert(1)",
    "data:text/html,abc",
    "//museum.example",
    "file:///foo",
    "https://name:password@museum.example",
    "bad url",
    "https://",
    "",
  ]) {
    expect(activityUrl(value)).toBeUndefined();
  }
});

test("readers see activity links but private booking details stay with the owner", () => {
  const trip = example();
  const stop = trip.stops[0];
  stop.booking = "Private reference";
  stop.items[0].publicLinks = links;
  stop.items[2].publicLinks = [links[0]];
  const guest = sharedTrip(structuredClone(publishable(trip)));
  expect(validTrip(guest)).toBe(true);
  expect(guest.stops[0].booking).toBe("");
  expect(activityLinks(guest.stops[0].items[0]).map((url) => url.href)).toEqual(
    links,
  );
  delete guest.stops[0].items[0].publicLinks;
  const edited = mergePlan(trip, publishable(guest));
  expect(edited.stops[0].booking).toBe(stop.booking);
  expect(activityLinks(edited.stops[0].items[0])).toEqual([]);
  expect(edited.stops[0].items[2].publicLinks).toEqual([links[0]]);
  guest.stops[0].items[0].publicLinks = ["javascript:alert(1)"];
  expect(validTrip(guest)).toBe(false);
  expect(activityLinks(guest.stops[0].items[0])).toEqual([]);
});

test("collaborators can edit notes and links separately and resolve competing links", () => {
  const trip = example(),
    a = structuredClone(trip),
    b = structuredClone(trip);
  a.stops[0].items[0].publicLinks = links;
  b.stops[0].items[0].publicNote = "Bring a ticket";
  const result = mergeTrip(trip, a, b);
  expect(result.differences).toEqual([]);
  expect(result.trip.stops[0].items[0]).toMatchObject({
    publicLinks: links,
    publicNote: "Bring a ticket",
  });
  b.stops[0].items[0].publicLinks = [links[1]];
  expect(mergeTrip(trip, a, b).differences[0].label).toContain("Public links");
});
