export const modes = [
  "Train",
  "Flight",
  "Bus",
  "Car",
  "Walk",
  "Bicycle",
  "Metro",
  "Tram",
  "Ferry",
] as const;
export type Mode = (typeof modes)[number];
export const colors: Record<Mode | "GPS", string> = {
  Train: "#ce4b20",
  Flight: "#245fc2",
  Bus: "#8b46ac",
  Car: "#ae7300",
  Walk: "#307d31",
  Bicycle: "#008581",
  Metro: "#c02d70",
  Tram: "#5850a9",
  Ferry: "#007da7",
  GPS: "#153f38",
};
export type XY = [number, number];
export type Place = { name: string; country: string; xy: XY; tz?: string };
export type Journey = {
  path: XY[];
  summary: string;
  minutes: number;
  start: string;
  end: string;
  lines: string[];
  stops: string[];
  link?: string;
  price?: string;
  mode: Mode;
};
export type Item = {
  id: string;
  name: string;
  time: string;
  day: number;
  publicNote?: string;
  publicLinks?: string[];
  xy?: XY;
};

// Links can also arrive through a shared plan or an imported backup.
export function activityUrl(raw: string): URL | undefined {
  if (typeof raw !== "string") return;
  const value = raw.trim();
  if (!value || /[\s\\]/.test(value)) return;
  const absolute = /^https?:\/\/[^/]/i.test(value);
  if (!absolute && /^[a-z][a-z\d+.-]*:|^\//i.test(value)) return;
  try {
    const url = new URL(absolute ? value : "https://" + value);
    if (url.username || url.password || !url.hostname.includes(".")) return;
    return url;
  } catch {
    return;
  }
}

export function activityLinks(item: Item): URL[] {
  if (!Array.isArray(item.publicLinks)) return [];
  return item.publicLinks.map(activityUrl).filter((url) => url !== undefined);
}

export type Stop = Place & {
  id: string;
  mode: Mode;
  nights: number;
  items: Item[];
  journey?: Journey;
  note: string;
  booking: string;
};
export type Photo = { id: string; src: string; shared: boolean };
export type Entry = {
  id: string;
  stop: string;
  date: string;
  text: string;
  photos: Photo[];
};
export type Track = { id: string; name: string; parts: XY[][] };
export type Trip = {
  id: string;
  title: string;
  date: string;
  stops: Stop[];
  entries: Entry[];
  tracks: Track[];
  completed: boolean;
  sample?: boolean;
};
export type PublicTrip = Omit<Trip, "entries" | "tracks" | "stops"> & {
  stops: Omit<Stop, "note" | "booking">[];
  photos: { stop: string; src: string }[];
};
export const uid = () => crypto.randomUUID();
export function isoDate(date: Date) {
  return (
    date.getFullYear() +
    "-" +
    String(date.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(date.getDate()).padStart(2, "0")
  );
}
export function dateAt(start: string, n = 0) {
  if (!start) return "";
  const d = new Date(start + "T12:00");
  d.setDate(d.getDate() + n);
  return isoDate(d);
}
export function fmt(iso: string, year = false) {
  return iso
    ? new Date(iso + "T12:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: year ? "numeric" : undefined,
      })
    : "Dates open";
}
export const days = (t: Trip, i = t.stops.length) =>
  t.stops.slice(0, i).reduce((s, p) => s + p.nights, 0);
export function toStop(p: Place, mode: Mode = "Train", nights = 0): Stop {
  return { ...p, mode, id: uid(), nights, items: [], note: "", booking: "" };
}
export function newTrip(title: string, date = "", stops: Stop[] = []): Trip {
  return {
    id: uid(),
    title,
    date,
    stops,
    entries: [],
    tracks: [],
    completed: false,
  };
}
export function example() {
  const s = [
    toStop(
      {
        name: "Paris",
        country: "France",
        tz: "Europe/Paris",
        xy: [2.3522, 48.8566],
      },
      "Train",
      2,
    ),
    toStop(
      {
        name: "Brussels",
        country: "Belgium",
        tz: "Europe/Brussels",
        xy: [4.3517, 50.8503],
      },
      "Train",
      2,
    ),
    toStop(
      {
        name: "Amsterdam",
        country: "Netherlands",
        tz: "Europe/Amsterdam",
        xy: [4.9041, 52.3676],
      },
      "Train",
      1,
    ),
  ];
  const activities = [
    ["Musée d’Orsay", "Walk by the Seine", "Montmartre"],
    ["Grand Place", "Dinner in Sablon", "Atomium"],
    ["Explore Jordaan", "Canal cruise", "Rijksmuseum"],
  ];
  s.forEach(
    (p, i) =>
      (p.items = activities[i].map((name, j) => ({
        id: uid(),
        name,
        time: j === 1 ? ["16:00", "19:00", "17:30"][i] : "",
        day: j === 2 ? -1 : 0,
      }))),
  );
  return { ...newTrip("Spring by rail", "2027-03-12", s), sample: true };
}
export function updateRoute(t: Trip, stops: Stop[]) {
  return {
    ...t,
    stops: stops.map((s, i) =>
      s.journey &&
      (s.mode !== s.journey.mode ||
        !i ||
        t.stops[t.stops.findIndex((v) => v.id === s.id) - 1]?.id !==
          stops[i - 1]?.id)
        ? { ...s, journey: undefined }
        : s,
    ),
  };
}
export function publishable(t: Trip): PublicTrip {
  return {
    id: t.id,
    title: t.title,
    date: t.date,
    completed: t.completed,
    stops: t.stops.map(({ note, booking, ...rest }) => rest),
    photos: t.entries.flatMap((e) =>
      e.photos
        .filter((p) => p.shared)
        .map((p) => ({ src: p.src, stop: e.stop })),
    ),
  };
}
export function sharedTrip(t: PublicTrip): Trip {
  return {
    id: t.id,
    title: t.title,
    date: t.date,
    completed: t.completed,
    stops: t.stops.map((s) => ({ ...s, note: "", booking: "" })),
    entries: t.photos.map((p, i) => ({
      id: "p" + i,
      stop: p.stop,
      text: "",
      date: "",
      photos: [{ id: String(i), src: p.src, shared: true }],
    })),
    tracks: [],
  };
}
export function mergePlan(original: Trip, plan: PublicTrip): Trip {
  const x = sharedTrip(plan);
  return {
    ...original,
    title: x.title,
    date: x.date,
    stops: x.stops.map((s) => {
      const prev = original.stops.find((v) => v.id === s.id);
      return { ...s, note: prev?.note || "", booking: prev?.booking || "" };
    }),
  };
}
export function validTrip(v: any): v is Trip {
  return (
    !!v &&
    typeof v.title === "string" &&
    typeof v.date === "string" &&
    typeof v.id === "string" &&
    Array.isArray(v.stops) &&
    v.stops.every(
      (s: any) =>
        s &&
        typeof s.name === "string" &&
        Array.isArray(s.xy) &&
        s.xy.length === 2 &&
        s.xy.every(Number.isFinite) &&
        modes.includes(s.mode) &&
        Array.isArray(s.items) &&
        s.items.every(
          (item: Item) =>
            item &&
            (item.publicNote === undefined ||
              typeof item.publicNote === "string") &&
            (item.publicLinks === undefined ||
              (Array.isArray(item.publicLinks) &&
                item.publicLinks.every((link) => !!activityUrl(link)))),
        ) &&
        Number.isInteger(s.nights) &&
        s.nights >= 0 &&
        s.nights <= 365,
    ) &&
    Array.isArray(v.entries) &&
    Array.isArray(v.tracks)
  );
}
export function parseGpx(xml: string, name: string): Track {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const segments = Array.from(doc.querySelectorAll("trkseg,rte"));
  const parts = segments
    .map((seg) =>
      Array.from(seg.querySelectorAll("trkpt,rtept"))
        .filter((p) => p.hasAttribute("lat") && p.hasAttribute("lon"))
        .map(
          (p) =>
            [
              Number(p.getAttribute("lon")),
              Number(p.getAttribute("lat")),
            ] as XY,
        )
        .filter(([x, y]) => Math.abs(x) <= 180 && Math.abs(y) <= 90),
    )
    .filter((p) => p.length > 1);
  if (doc.querySelector("parsererror") || !parts.length)
    throw Error("Select a GPX file with a recorded track or route.");
  return { id: uid(), name, parts };
}
export function distance(a: XY, b: XY) {
  const deg = Math.PI / 180,
    sq = (x: number) => Math.sin(x / 2) ** 2;
  return (
    12742 *
    Math.asin(
      Math.sqrt(
        Math.min(
          1,
          sq((b[1] - a[1]) * deg) +
            Math.cos(a[1] * deg) *
              Math.cos(b[1] * deg) *
              sq((b[0] - a[0]) * deg),
        ),
      ),
    )
  );
}
export function lengthKm(points: XY[]) {
  return points.reduce(
    (total, p, i) => (i ? total + distance(points[i - 1], p) : 0),
    0,
  );
}
export const duration = (m: number) =>
  m < 60
    ? m + " min"
    : Math.floor(m / 60) + "h " + (m % 60 ? (m % 60) + "m" : "");
export const clock = (d: string, tz?: string) =>
  new Date(d).toLocaleTimeString("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
  });
export function timeInZone(d: string, tz?: string) {
  if (!tz) return new Date(d).toISOString();
  const wall = Date.parse(d + "Z");
  let t = wall;
  for (let i = 0; i < 2; i++) {
    const fmt = new Intl.DateTimeFormat("sv-SE", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    t += wall - Date.parse(fmt.format(new Date(t)).replace(" ", "T") + "Z");
  }
  return new Date(t).toISOString();
}
