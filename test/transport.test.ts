import { it, expect } from "vitest";
import { nearby, publishedFare, first, arc } from "../src/services";

it("prioritizes nearby major airports and omits distant airports", () => {
  const list = nearby(
    [
      ["LHR", "London", [-0.45, 51.47], 1],
      ["ORY", "Orly", [2.36, 48.73], 0],
      ["CDG", "Paris Charles de Gaulle", [2.55, 49], 1],
    ],
    first[0],
  );
  expect(list.map((a) => a.code)).toEqual(["CDG", "ORY"]);
  const path = arc(list[0].xy, list[1].xy);
  expect(path[0]).toEqual(list[0].xy);
  expect(path.at(-1)?.[1]).toBeCloseTo(list[1].xy[1]);
});
it("shows single fares and avoids misleading partial costs", () => {
  const product = { name: "Adult", amount: 24, currency: "EUR" };
  const fare = { effectiveFareLegProducts: [[product]] };
  expect(publishedFare([fare])).toContain("€24.00");
  expect(publishedFare([fare, fare])).toBeUndefined();
  expect(
    publishedFare([{ ...fare, rule: "A_AB_B", transferProducts: [product] }]),
  ).toBeUndefined();
  expect(publishedFare([])).toBeUndefined();
});
