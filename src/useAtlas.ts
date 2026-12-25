import { useEffect, useRef, useState } from "react";
import { get, set, createStore } from "idb-keyval";
import {
  example,
  type Trip,
  type Track,
  uid,
  newTrip,
  validTrip,
} from "./model";
import {
  cloud,
  role,
  token,
  sharedId,
  openSnapshot,
  albumFiles,
  push,
  rpc,
  unpack,
  type Remote,
} from "./cloud";
import { mergeTrip, same } from "./merge";
type Review = { base?: Trip; local: Trip; shared: Trip };
import {
  visibleSelection,
  reconcileHidden,
  type Visibility,
} from "./visibility";
const emptyView: Trip = {
  id: "",
  title: "",
  date: "",
  completed: false,
  stops: [],
  tracks: [],
  entries: [],
};
type State = Visibility & {
  bases?: Record<string, Trip | undefined>;
  reviews?: Record<string, Review | undefined>;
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
export type Profile = { id: string; email: string };
type Shared = { id: string; title: string; editing: boolean };
export function useAtlas(user: Profile | null) {
  const profile = user?.id || "",
    account = user?.email || "",
    storageKey = "library:" + (profile || "offline");
  const mounted = useRef(true);
  const gps = useRef({ trip: "", seq: 0 });
  const [state, render] = useState<State>(),
    [message, show] = useState(""),
    [error, setError] = useState(""),
    [status, statusText] = useState("Loading"),
    [admin, setAdmin] = useState(false),
    [shared, setShared] = useState<Shared[]>([]),
    [links, linkState] = useState<Record<string, Remote>>({}),
    [fixes, changeFixes] = useState<[number, number, string][]>([]),
    [guestRoom, setGuestRoom] = useState<string>();
  const conflict = Object.values(state?.reviews || {}).find(Boolean);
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
    if (!mounted.current) return;
    if (owner) {
      const active = visibleSelection(s.trips, s.active, s.hidden);
      if (active !== s.active) s = { ...s, active };
      if (data.current && active !== data.current.active) {
        gps.current = { trip: "", seq: 0 };
        changeFixes([]);
      }
    }
    data.current = s;
    render(s);
    if (owner)
      set(storageKey, s, store)
        .then(() => {
          if (!account) statusText("Saved on device");
        })
        .catch(() => statusText("Storage full · export now"));
  }
  const syncRef = useRef<() => void>(() => {});
  syncRef.current = sync;
  async function sync() {
    if (!mounted.current || !cloud || role === "copy" || (owner && !account))
      return;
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
      const delta = owner
        ? await rpc("library", { known: current!.rev, profile })
        : null;
      const rows: Remote[] = owner
        ? delta.rows
        : [
            await rpc("follow", {
              access_id: token,
              editing: role === "edit",
              shared_id: sharedId,
              known: current?.rev[current.active] || 0,
            }),
          ];
      if (!mounted.current) return;
      if (owner) {
        setAdmin(delta.admin);
        setShared(delta.shared);
        const s = data.current!;
        const localSamples = s.trips
          .filter((t) => t.sample && s.hidden?.includes(t.id))
          .map((t) => t.id);
        const hidden = reconcileHidden(
          [...delta.hidden, ...localSamples],
          s.pendingVisibility,
        );
        if (!same(s.hidden || [], hidden)) save({ ...s, hidden });
      }
      if (!owner && !rows[0]) {
        setGuestRoom(undefined);
        setError("This link has been disabled or is no longer valid.");
        return;
      }
      setError("");
      if (!owner) setGuestRoom(rows[0].room);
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
        if (
          !row ||
          (data.current?.rev[row.id] || 0) >= row.rev ||
          data.current?.reviews?.[row.id]
        )
          continue;
        const remote = unpack(row);
        if (!validTrip(remote)) throw Error("Invalid cloud trip");
        const s = data.current || starting(remote);
        const id = row.id,
          local = s.trips.find((t) => t.id === id),
          base = s.bases?.[id];
        let next = remote,
          review: Review | undefined;
        if (s.dirty[id] && local) {
          const result = base && mergeTrip(base, local, remote);
          if (!result || result.differences.length) {
            review = { base, local, shared: remote };
            next = local;
          } else next = result.trip;
        }
        const dirty = !!review || !same(next, remote);
        save({
          ...s,
          trips: local
            ? s.trips.map((t) => (t.id === id ? next : t))
            : [next, ...s.trips],
          rev: { ...s.rev, [id]: row.rev },
          bases: { ...s.bases, [id]: dirty ? remote : undefined },
          dirty: { ...s.dirty, [id]: dirty },
          reviews: { ...s.reviews, [id]: review },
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
      for (const { id } of current.trips) {
        const before = data.current!;
        const trip = before.trips.find((t) => t.id === id);
        if (!trip || !before.dirty[id] || before.reviews?.[id] || trip.sample)
          continue;
        if (before.rev[id] && !rows.some((r) => r.id === id)) {
          statusText("Trip removed · export your edits");
          continue;
        }
        if (!mounted.current) return;
        const rev = await push(trip, before.rev[id] || 0, profile);
        const s = data.current!;
        const latest = s.trips.find((v) => v.id === id);
        if (!latest) continue;
        const dirty = latest !== trip;
        save({
          ...s,
          rev: { ...s.rev, [id]: rev },
          dirty: { ...s.dirty, [id]: dirty },
          bases: { ...s.bases, [id]: dirty ? trip : undefined },
        });
      }
      if (owner) {
        for (const [trip_id, hidden] of Object.entries(
          data.current!.pendingVisibility || {},
        )) {
          const before = data.current!;
          if (
            before.trips.some((t) => t.id === trip_id) &&
            !before.rev[trip_id]
          )
            continue;
          await rpc("visibility", { profile, trip_id, hidden });
          if (!mounted.current) return;
          const latest = data.current!;
          if (latest.pendingVisibility?.[trip_id] === hidden) {
            const pendingVisibility = { ...latest.pendingVisibility };
            delete pendingVisibility[trip_id];
            save({ ...latest, pendingVisibility });
          }
        }
      }
      const active = data.current!.active;
      if (owner && rows.some((r) => r.id === active && r.device)) {
        if (gps.current.trip !== active) {
          gps.current = { trip: active, seq: 0 };
          changeFixes([]);
        }
        const cursor = gps.current;
        const added: [number, number, string, number][] = await rpc(
          "positions",
          { trip_id: active, after_seq: cursor.seq },
        );
        if (
          added.length &&
          gps.current === cursor &&
          data.current?.active === active
        ) {
          cursor.seq = added.at(-1)![3];
          changeFixes((prev) =>
            [
              ...prev,
              ...added.map(([x, y, time]): [number, number, string] => [
                x,
                y,
                time,
              ]),
            ].sort((a, b) => Date.parse(a[2]) - Date.parse(b[2])),
          );
        }
      } else if (gps.current.trip) {
        gps.current = { trip: "", seq: 0 };
        changeFixes([]);
      }

      statusText(
        Object.values(data.current?.reviews || {}).some(Boolean)
          ? "Review edits"
          : Object.values(data.current?.dirty || {}).some(Boolean)
            ? "Pending sync"
            : owner
              ? "Synced"
              : "Shared trip",
      );
    } catch (e) {
      const s = (e as Error).message;
      if (!owner && !data.current)
        setError("Cannot open this trip. Check your connection and the link.");
      statusText(owner ? "Saved locally · sync paused" : "Sync interrupted");
      if (s.includes("conflict")) {
        pending.current = true;
        statusText("Checking new edits");
      }
    } finally {
      inSync.current = false;
      if (pending.current) {
        pending.current = false;
        setTimeout(() => syncRef.current(), 120);
      }
    }
  }
  useEffect(() => {
    mounted.current = true;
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
      async function openLibrary() {
        let library = await get<State>(storageKey, store);
        if (!library) {
          const legacy = await get<State>("library", store);
          // Only the original administrator can inherit a pre-account cloud cache.
          if (legacy && profile && cloud) {
            try {
              await rpc("invites");
              if (
                (await cloud.auth.getSession()).data.session?.user.id ===
                profile
              )
                library = legacy;
            } catch {
              /* New accounts never inherit the previous user's cache. */
            }
          } else if (!profile && legacy && !Object.keys(legacy.rev).length)
            library = legacy;
        }
        if (!mounted.current) return;
        if (library) save(library);
        else {
          const initial = starting(example());
          data.current = initial;
          render(initial);
        }
        statusText("Saved on device");
      }
      openLibrary().catch(() => {
        save(starting(example()));
        statusText("Storage unavailable");
      });
    } else if (!cloud)
      setError("This Atlas installation has no cloud connection.");
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!cloud || role === "copy" || (owner && !account)) return;
    const fn = () => {
      if (!document.hidden) void sync();
    };
    fn();
    const id = setInterval(
      fn,
      owner && !links[state?.active || ""]?.device ? 60000 : 20000,
    );
    window.addEventListener("online", fn);
    document.addEventListener("visibilitychange", fn);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", fn);
      document.removeEventListener("visibilitychange", fn);
    };
  }, [
    account,
    !!state,
    conflict,
    state?.active,
    !!links[state?.active || ""]?.device,
  ]);
  useEffect(() => {
    if (
      !state ||
      (!Object.values(state.dirty).some(Boolean) &&
        !Object.keys(state.pendingVisibility || {}).length)
    )
      return;
    const id = setTimeout(() => syncRef.current(), 50);
    return () => clearTimeout(id);
  }, [state, account]);
  // Link editors keep changes in memory until the server confirms the write.
  const unsavedGuest =
    role === "edit" && Object.values(state?.dirty || {}).some(Boolean);
  useEffect(() => {
    if (!unsavedGuest || error) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedGuest, error]);
  function setHidden(id: string, hidden: boolean) {
    if (!owner || !id || !data.current) return;
    const s = data.current,
      change = { [id]: hidden };
    const cloudTrip = !!account && !s.trips.find((t) => t.id === id)?.sample;
    save({
      ...s,
      hidden: reconcileHidden(s.hidden || [], change),
      pendingVisibility: cloudTrip
        ? { ...s.pendingVisibility, ...change }
        : s.pendingVisibility,
    });
    if (cloudTrip) statusText(navigator.onLine ? "Pending sync" : "Offline");
  }
  function choose(t: Trip) {
    gps.current = { trip: "", seq: 0 };
    save({ ...data.current!, active: t.id });
    changeFixes([]);
  }
  function put(t: Trip, source = state?.trips.find((v) => v.id === t.id)) {
    if (!canEdit) return;
    const s = data.current!;
    const current = s.trips.find((v) => v.id === t.id);
    if (s.reviews?.[t.id] || (source && !current)) return;
    let trip: Trip = { ...t, sample: false };
    let review: Review | undefined;
    if (source && current && source !== current) {
      const result = mergeTrip(source, trip, current);
      if (result.differences.length)
        review = { base: source, local: trip, shared: current };
      else trip = result.trip;
    }
    save({
      ...s,
      active: t.id,
      bases: { ...s.bases, [t.id]: s.dirty[t.id] ? s.bases?.[t.id] : current },
      reviews: { ...s.reviews, [t.id]: review },
      trips: [trip, ...s.trips.filter((v) => v.id !== t.id)],
      dirty: { ...s.dirty, [t.id]: true },
    });
    if (account || !owner) statusText("Pending sync");
  }
  async function remove(t: Trip) {
    if (!owner) return;
    let s = data.current!;
    if (s.rev[t.id]) {
      if (!account || !navigator.onLine)
        throw Error("Sign in and reconnect to remove this synced trip.");
      await rpc("delete", { trip_id: t.id });
      void albumFiles({ cleanup: true }).catch(() => {});
      s = data.current!;
    }
    const trips = s.trips.filter((x) => x.id !== t.id);
    if (!trips.length) trips.push(newTrip("My next trip"));
    const rev = { ...s.rev },
      dirty = { ...s.dirty };
    delete rev[t.id];
    delete dirty[t.id];
    save({
      ...s,
      trips,
      active: trips[0].id,
      rev,
      dirty,
      bases: { ...s.bases, [t.id]: undefined },
      reviews: { ...s.reviews, [t.id]: undefined },
    });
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
    void syncRef.current();
    if (kind === "device" && !enabled) changeFixes([]);
  }
  function resolve(choices: boolean[]) {
    if (!conflict) return;
    const { base, local, shared } = conflict;
    const s = data.current!,
      id = local.id;
    const next = base
      ? mergeTrip(base, local, shared, choices).trip
      : choices[0]
        ? local
        : shared;
    const dirty = !same(s.bases?.[id], next);
    save({
      ...s,
      trips: s.trips.map((v) => (v.id === id ? next : v)),
      dirty: { ...s.dirty, [id]: dirty },
      bases: { ...s.bases, [id]: dirty ? s.bases?.[id] : undefined },
      reviews: { ...s.reviews, [id]: undefined },
    });
  }
  const allHidden = !!state && !state.active && owner;
  const trip = allHidden
    ? emptyView
    : state?.trips.find((t) => t.id === state.active);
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
    allHidden,
    setHidden,
    put,
    remove,
    flash,
    message,
    status,
    error,
    account,
    admin,
    shared,
    links: links[state?.active || ""],
    access,
    sync,
    live,
    fixes,
    conflict,
    room:
      (!error &&
        (owner
          ? account &&
            trip &&
            (links[trip.id]?.editor ||
              links[trip.id]?.viewer ||
              links[trip.id]?.collaborators)
            ? links[trip.id].room
            : undefined
          : guestRoom)) ||
      undefined,
    resolve,
  };
}
