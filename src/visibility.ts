import type { Trip } from "./model";

export type Visibility = {
  hidden?: string[];
  pendingVisibility?: Record<string, boolean>;
};

export function visibleSelection(
  trips: Trip[],
  active: string,
  hidden: string[] = [],
) {
  const visible = (t: Trip) => !hidden.includes(t.id);
  return trips.some((t) => t.id === active && visible(t))
    ? active
    : trips.find(visible)?.id || "";
}

// An offline change takes precedence over a server response until acknowledged.
export function reconcileHidden(
  remote: string[],
  pending: Record<string, boolean> = {},
) {
  const hidden = new Set(remote);
  for (const [id, hide] of Object.entries(pending)) {
    if (hide) hidden.add(id);
    else hidden.delete(id);
  }
  return [...hidden];
}

export function worldTrips(
  trips: Trip[],
  hidden: string[],
  completedOnly: boolean,
) {
  const own = trips.filter((t) => !t.sample);
  return (own.length ? own : trips).filter(
    (t) =>
      !hidden.includes(t.id) &&
      (!completedOnly || t.completed) &&
      (t.stops.length || t.tracks.length),
  );
}
