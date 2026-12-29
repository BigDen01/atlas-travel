import type { Trip } from "./model";

type Row = Record<string, any>;
export type Difference = { label: string; local: string; shared: string };
export function same(a: any, b: any): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a))
    return a.length === b.length && a.every((v, i) => same(v, b[i]));
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) =>
    same(a[k], b[k]),
  );
}
function describe(v: any): string {
  if (v === undefined) return "Removed";
  if (Array.isArray(v)) return v.map(describe).join(" → ");
  if (v && typeof v === "object")
    return (
      v.name || v.journey?.summary || v.mode || v.title || v.text || "Edited"
    );
  return String(v) || "Empty";
}
const labels: Record<string, string> = {
  title: "Trip name",
  date: "Date",
  name: "Name",
  time: "Time",
  nights: "Nights",
  day: "Day",
  route: "Transport",
  note: "Private note",
  publicNote: "Public notes",
  publicLinks: "Public links",
  booking: "Booking",
  text: "Journal",
};

// Both snapshots start at base. Never use array offsets as record identities.
export function mergeTrip(
  base: Trip,
  local: Trip,
  shared: Trip,
  choices: boolean[] = [],
) {
  const differences: Difference[] = [];
  function decide(
    label: string,
    a: any,
    b: any,
    values = [describe(a), describe(b)],
  ) {
    const mine = choices[differences.length];
    differences.push({ label, local: values[0], shared: values[1] });
    return mine ? a : b;
  }
  function rows(o: Row[], a: Row[], b: Row[], label: string, key: string) {
    const map = (list: Row[]) => new Map(list.map((x) => [x.id, x]));
    const old = map(o),
      mine = map(a),
      theirs = map(b);
    const merged = new Map<string, Row>();
    for (const id of new Set([
      ...old.keys(),
      ...theirs.keys(),
      ...mine.keys(),
    ])) {
      const item = old.get(id) || mine.get(id) || theirs.get(id)!;
      const result = merge(
        old.get(id),
        mine.get(id),
        theirs.get(id),
        [label, item.name || key].filter(Boolean).join(" · "),
        key,
      );
      if (result) merged.set(id, result);
    }
    const common = (list: Row[]) =>
      list
        .map((x) => x.id)
        .filter(
          (id) =>
            merged.has(id) && old.has(id) && mine.has(id) && theirs.has(id),
        );
    const initial = common(o),
      left = common(a),
      right = common(b);
    const order: string[] =
      key !== "stops" || same(left, initial) || same(left, right)
        ? right
        : same(right, initial)
          ? left
          : decide(
              "Stop order",
              left,
              right,
              [left, right].map((ids) =>
                ids.map((id) => merged.get(id)!.name).join(" → "),
              ),
            );
    // Place concurrent additions next to their surviving neighbours.
    for (const list of [b, a]) {
      let cursor = 0;
      for (const { id } of list) {
        if (!merged.has(id)) continue;
        const i = order.indexOf(id);
        if (i < 0) order.splice(cursor++, 0, id);
        else cursor = i + 1;
      }
    }
    return order.map((id) => merged.get(id)!);
  }
  function merge(o: any, a: any, b: any, label: string, key: string): any {
    if (same(a, b) || same(o, a)) return b;
    if (same(o, b)) return a;
    if (
      Array.isArray(o) &&
      Array.isArray(a) &&
      Array.isArray(b) &&
      ["stops", "items", "tracks", "entries", "photos"].includes(key)
    ) {
      return rows(o, a, b, label, key);
    }
    if (
      o &&
      a &&
      b &&
      typeof o === "object" &&
      !Array.isArray(o) &&
      key !== "route"
    ) {
      const result: Row = {};
      for (const k of new Set([
        ...Object.keys(o),
        ...Object.keys(a),
        ...Object.keys(b),
      ])) {
        if (key === "stops" && k === "journey") continue;
        if (key === "stops" && k === "mode") {
          const route = (v: Row) => ({ mode: v.mode, journey: v.journey });
          Object.assign(
            result,
            merge(
              route(o),
              route(a),
              route(b),
              label + " · Transport",
              "route",
            ),
          );
          continue;
        }
        const path = [
          label,
          ["stops", "items", "entries", "tracks", "photos"].includes(k)
            ? ""
            : labels[k] || k,
        ]
          .filter(Boolean)
          .join(" · ");
        const value = merge(o[k], a[k], b[k], path, k);
        if (value !== undefined)
          Object.defineProperty(result, k, {
            value,
            enumerable: true,
            writable: true,
            configurable: true,
          });
      }
      return result;
    }
    return decide(label || "Trip", a, b);
  }
  const trip: Trip = merge(base, local, shared, "", "trip");
  // A route belongs to an ordered pair. Discard stale paths after a move.
  const stops = trip.stops.map((s, i) => {
    if (!s.journey) return s;
    const valid =
      i > 0 &&
      s.mode === s.journey.mode &&
      [local, shared].some((t) => {
        const j = t.stops.findIndex((v) => v.id === s.id);
        return (
          t.date === trip.date &&
          j > 0 &&
          t.stops[j - 1].id === trip.stops[i - 1].id &&
          same(t.stops[j].journey, s.journey)
        );
      });
    return valid ? s : { ...s, journey: undefined };
  });
  return { trip: { ...trip, stops }, differences };
}
