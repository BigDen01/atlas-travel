import { useEffect, useRef, useState } from "react";
import { get, set, createStore } from "idb-keyval";
import {
  example,
  type Trip,
  type Track,
  uid,
  newTrip,
  validTrip,
  mergePlan,
} from "./model";
import {
  cloud,
  role,
  token,
  openSnapshot,
  push,
  rpc,
  unpack,
  type Remote,
} from "./cloud";
type State = {
  trips: Trip[];
  active: string;
  rev: Record<string, number>;
  dirty: Record<string, boolean>;
};
const store = createStore("atlas-planner-v1", "trips");
function starting(trip: Trip): State {
  return { trips: [trip], active: trip.id, rev: {}, dirty: {} };
}
export const owner = role === "owner",
  canEdit = owner || role === "edit";
export function useAtlas() {
  const [state, render] = useState<State>(),
    [message, show] = useState(""),
    [error, setError] = useState(""),
    [status, statusText] = useState("Loading"),
    [account, login] = useState(""),
    [links, linkState] = useState<Record<string, Remote>>({}),
    [fixes, changeFixes] = useState<[number, number, string][]>([]),
    [conflict, setConflict] = useState<Remote>();
  const data = useRef<State | undefined>(undefined),
    timer = useRef<number | undefined>(undefined),
    inSync = useRef(false),
    pending = useRef(false);
  const flash = (msg: string) => {
    show(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => show(""), 4800);
  };
  function save(s: State) {
    data.current = s;
    render(s);
    if (owner)
      set("library", s, store)
        .then(() => {
          if (!account) statusText("Saved on device");
        })
        .catch(() => statusText("Storage full · export now"));
  }
  async function sync() {
    if (!cloud || role === "copy" || (owner && !account) || conflict) return;
    if (!navigator.onLine) {
      statusText("Offline");
      return;
    }
    if (inSync.current) {
      pending.current = true;
      return;
    }
    inSync.current = true;
    try {
      let current = data.current;
      if (owner && !current) return;
      const rows: Remote[] = owner
        ? await rpc("list")
        : [await rpc("read", { access_id: token, editing: role === "edit" })];
      if (!owner && !rows[0]) {
        setError("This link has been disabled or is no longer valid.");
        return;
      }
      setError("");
      if (owner) {
        linkState(Object.fromEntries(rows.map((r) => [r.id, r])));
        const v = data.current!,
          remaining = v.trips.filter(
            (t) =>
              !v.rev[t.id] || rows.some((r) => r.id === t.id) || v.dirty[t.id],
          );
        if (remaining.length !== v.trips.length) {
          if (!remaining.length) remaining.push(newTrip("My next trip"));
          save({
            ...v,
            trips: remaining,
            active: remaining.some((t) => t.id === v.active)
              ? v.active
              : remaining[0].id,
          });
        }
      }
      for (const row of rows) {
        if (!row || data.current?.rev[row.id] === row.rev) continue;
        const remote = unpack(row);
        if (!validTrip(remote)) throw Error("Invalid cloud trip");
        const s = data.current || starting(remote);
        if (s.dirty[row.id]) {
          setConflict(row);
          statusText("Review edits");
          return;
        }
        save({
          ...s,
          trips: [remote, ...s.trips.filter((t) => t.id !== row.id)],
          rev: { ...s.rev, [row.id]: row.rev },
        });
      }
      current = data.current;
      if (!current) return;
      if (
        owner &&
        current.trips.length > 1 &&
        current.trips.some((t) => t.sample) &&
        rows.length
      ) {
        const trips = current.trips.filter((t) => !t.sample);
        current = {
          ...current,
          trips,
          active: trips.some((v) => v.id === current!.active)
            ? current.active
            : trips[0].id,
        };
        save(current);
      }
      for (const trip of current.trips) {
        if (!current.dirty[trip.id] || trip.sample) continue;
        const rev = await push(trip, current.rev[trip.id] || 0);
        const s = data.current!;
        save({
          ...s,
          rev: { ...s.rev, [trip.id]: rev },
          dirty: {
            ...s.dirty,
            [trip.id]: s.trips.find((v) => v.id === trip.id) !== trip,
          },
        });
      }
      if (owner && rows.some((r) => r.id === current!.active && r.device))
        changeFixes(await rpc("track", { trip_id: current.active }));
      else changeFixes([]);
      statusText(owner ? "Synced" : "Shared trip");
    } catch (e) {
      const s = (e as Error).message;
      if (!owner && !data.current)
        setError("Cannot open this trip. Check your connection and the link.");
      statusText(owner ? "Saved locally · sync paused" : "Sync interrupted");
      if (s.includes("conflict")) statusText("Sync conflict · retrying");
    } finally {
      inSync.current = false;
      if (pending.current) {
        pending.current = false;
        setTimeout(sync, 500);
      }
    }
  }
  useEffect(() => {
    if (role === "copy") {
      try {
        save(starting(openSnapshot(token!)));
        statusText("Read-only copy");
      } catch {
        setError(
          "This copy could not be opened. Check that the full link was pasted.",
        );
      }
    } else if (owner) {
      get<State>("library", store)
        .then((s) => {
          save(s || starting(example()));
          statusText("Saved on device");
        })
        .catch(() => {
          save(starting(example()));
          statusText("Storage unavailable");
        });
    } else if (!cloud)
      setError("This Atlas installation has no cloud connection.");
    if (!cloud || !owner) return;
    const {
      data: { subscription },
    } = cloud.auth.onAuthStateChange((_event, session) =>
      login(session?.user.email || ""),
    );
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!cloud || role === "copy" || (owner && !account)) return;
    const fn = () => {
      if (!document.hidden) void sync();
    };
    fn();
    const id = setInterval(fn, 20000);
    window.addEventListener("online", fn);
    document.addEventListener("visibilitychange", fn);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", fn);
      document.removeEventListener("visibilitychange", fn);
    };
  }, [account, !!state, conflict, state?.active]);
  useEffect(() => {
    if (!state || !Object.values(state.dirty).some(Boolean)) return;
    const id = setTimeout(sync, 700);
    return () => clearTimeout(id);
  }, [state, account]);
  function choose(t: Trip) {
    save({ ...data.current!, active: t.id });
    changeFixes([]);
  }
  function put(t: Trip) {
    if (!canEdit) return;
    const s = data.current!;
    const trip = { ...t, sample: false };
    save({
      ...s,
      active: t.id,
      trips: [trip, ...s.trips.filter((v) => v.id !== t.id)],
      dirty: { ...s.dirty, [t.id]: true },
    });
    if (account || !owner) statusText("Pending sync");
  }
  async function remove(t: Trip) {
    if (!owner) return;
    const s = data.current!;
    if (s.rev[t.id]) {
      if (!account || !navigator.onLine)
        throw Error("Sign in and reconnect to remove this synced trip.");
      await rpc("delete", { trip_id: t.id });
    }
    const trips = s.trips.filter((x) => x.id !== t.id);
    if (!trips.length) trips.push(newTrip("My next trip"));
    const rev = { ...s.rev },
      dirty = { ...s.dirty };
    delete rev[t.id];
    delete dirty[t.id];
    save({ ...s, trips, active: trips[0].id, rev, dirty });
  }
  async function access(kind: string, enabled: boolean) {
    const s = data.current!,
      id = s.active;
    if (!s.rev[id] || s.dirty[id]) {
      await sync();
      if (!data.current?.rev[id] || data.current?.dirty[id])
        throw Error("Sync your trip first.");
    }
    const code = await rpc("access", { trip_id: id, kind, enabled });
    linkState((prev) => ({ ...prev, [id]: { ...prev[id], [kind]: code } }));
    if (kind === "device" && !enabled) changeFixes([]);
  }
  function resolve(keepLocal: boolean) {
    if (!conflict) return;
    const s = data.current!,
      id = conflict.id,
      remote = unpack(conflict),
      local = s.trips.find((t) => t.id === id)!;
    const reconciled = owner
      ? {
          ...mergePlan(local, conflict.plan),
          entries: [
            ...local.entries,
            ...remote.entries.filter(
              (a) => !local.entries.some((b) => a.id === b.id),
            ),
          ],
        }
      : remote;
    save({
      ...s,
      trips: s.trips.map((t) =>
        t.id === id ? (keepLocal ? local : reconciled) : t,
      ),
      rev: { ...s.rev, [id]: conflict.rev },
      dirty: { ...s.dirty, [id]: keepLocal || owner },
    });
    setConflict(undefined);
  }
  const trip = state?.trips.find((t) => t.id === state.active);
  const live: Track[] = [];
  if (fixes.length && trip) {
    const parts: Track["parts"] = [];
    fixes.forEach(([x, y, ts], i) => {
      if (!i || Date.parse(ts) - Date.parse(fixes[i - 1][2]) > 300000)
        parts.push([]);
      parts.at(-1)!.push([x, y]);
    });
    live.push({ id: "live-" + fixes.length, name: "Live track", parts });
  }
  return {
    state,
    trip,
    choose,
    put,
    remove,
    flash,
    message,
    status,
    error,
    account,
    links: links[state?.active || ""],
    access,
    sync,
    live,
    fixes,
    conflict,
    resolve,
  };
}
