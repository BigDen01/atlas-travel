import { createClient } from "@supabase/supabase-js";
import { strFromU8, strToU8, deflateSync, inflateSync } from "fflate";
import {
  type PublicTrip,
  type Trip,
  sharedTrip,
  publishable,
  mergePlan,
  validTrip,
} from "./model";
export const base = location.origin + location.pathname;
const service = import.meta.env.VITE_SUPABASE_URL as string | undefined;
export const cloud =
  service && import.meta.env.VITE_SUPABASE_ANON_KEY
    ? createClient(service, import.meta.env.VITE_SUPABASE_ANON_KEY, {
        auth: {
          detectSessionInUrl:
            !new URLSearchParams(location.hash.slice(1)).has("access_token") &&
            !/(^#|&)(copy|edit|view|join|member)=/.test(location.hash) &&
            !!new URLSearchParams(location.search).get("code"),
          flowType: "pkce",
          storageKey: "atlas.session",
        },
      })
    : null;
export const trackingUrl = (key: string) =>
  service + "/functions/v1/atlas-track?device=" + key;
export const hash = new URLSearchParams(location.hash.slice(1));
export const sharedId = hash.get("member");
export const invite = hash.get("join");
export const role = sharedId
  ? hash.get("mode") === "edit"
    ? "edit"
    : "view"
  : hash.has("edit")
    ? "edit"
    : hash.has("view")
      ? "view"
      : hash.has("copy")
        ? "copy"
        : "owner";
export const token = sharedId ? null : hash.get(role);
export async function rpc(fn: string, params: Record<string, unknown> = {}) {
  if (!cloud) throw Error("Atlas Cloud is not connected.");
  const { data, error } = await cloud.rpc("atlas_" + fn, params);
  if (error) throw Error(error.message);
  return data;
}
export function snapshot(trip: Trip) {
  const shared = publishable(trip);
  shared.photos = [];
  for (const s of shared.stops)
    if (s.journey) {
      s.journey = {
        ...s.journey,
        path: s.journey.path.filter(
          (_, i, a) => i === a.length - 1 || i % Math.ceil(a.length / 80) === 0,
        ),
      };
    }
  const bytes = deflateSync(strToU8(JSON.stringify(shared)));
  if (bytes.length > 42000)
    throw Error(
      "This itinerary is too large for a snapshot link. Use Print to save a PDF.",
    );
  let data = "";
  for (const n of bytes) data += String.fromCharCode(n);
  return base + "#copy=" + encodeURIComponent(btoa(data));
}
export function openSnapshot(payload: string) {
  if (payload.length > 62000) throw Error("Invalid link");
  const bytes = Uint8Array.from(atob(payload), (x) => x.charCodeAt(0));
  const t = sharedTrip(
    JSON.parse(strFromU8(inflateSync(bytes, { out: new Uint8Array(3000000) }))),
  );
  if (!validTrip(t)) throw Error("Invalid trip");
  return t;
}
export type Remote = {
  collaborators?: boolean;
  room?: string;
  id: string;
  rev: number;
  plan: PublicTrip;
  private_data?: Trip;
  viewer?: string;
  editor?: string;
  device?: string;
};
export const unpack = (row: Remote) =>
  row.private_data
    ? mergePlan(row.private_data, row.plan)
    : sharedTrip(row.plan);
export async function push(trip: Trip, rev: number, profile: string) {
  if (role === "edit")
    return rpc(sharedId ? "contribute" : "edit", {
      ...(sharedId ? { shared_id: sharedId } : { access_id: token }),
      expected: rev,
      new_plan: publishable(trip),
    });
  return rpc("commit", {
    profile,
    trip_id: trip.id,
    expected: rev,
    new_plan: publishable(trip),
    // Route coordinates, activities and names are already stored in plan.
    new_private: {
      ...trip,
      stops: trip.stops.map(({ id, note, booking }) => ({ id, note, booking })),
    },
  });
}
export async function albumFiles(body: Record<string, unknown>) {
  if (!cloud) throw Error("Connect Atlas Cloud first.");
  const { data, error } = await cloud.functions.invoke("atlas-media", { body });
  if (error) {
    const info = await error.context?.json?.().catch(() => null);
    throw Error(
      info?.message ||
        "Album service unavailable. Try again or save to a synced folder.",
    );
  }
  return data;
}
