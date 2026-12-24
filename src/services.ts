import {
  type Mode,
  type XY,
  type Place,
  type Journey,
  distance,
  timeInZone,
  clock,
} from "./model";
const api = "https://api.transitous.org/api/v1/";
let cities: Promise<(string | number)[][]> | undefined;
export function cityData(): Promise<(string | number)[][]> {
  return (cities ??= fetch("./data/cities.json").then((r) => r.json()));
}
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const first: Place[] = [
  {
    name: "Paris",
    country: "France",
    xy: [2.3522, 48.8566],
    tz: "Europe/Paris",
  },
  {
    name: "Brussels",
    country: "Belgium",
    xy: [4.3517, 50.8503],
    tz: "Europe/Brussels",
  },
  {
    name: "Amsterdam",
    country: "Netherlands",
    xy: [4.9041, 52.3676],
    tz: "Europe/Amsterdam",
  },
  {
    name: "London",
    country: "United Kingdom",
    xy: [-0.1276, 51.5074],
    tz: "Europe/London",
  },
  { name: "Rome", country: "Italy", xy: [12.4964, 41.9028], tz: "Europe/Rome" },
  {
    name: "Metz",
    country: "France",
    xy: [6.1757, 49.1193],
    tz: "Europe/Paris",
  },
];
export async function localSearch(q: string) {
  if (!q.trim()) return first;
  const key = normalize(q.trim());
  const raw = await cityData();
  const matches = first.filter((p) => normalize(p.name).startsWith(key));
  for (const [name, country, x, y, , alias] of raw) {
    if (
      !normalize(String(name)).startsWith(key) &&
      !normalize(String(alias)).startsWith(key)
    )
      continue;
    if (!matches.some((p) => p.name === name && p.country === country))
      matches.push({
        name: String(name),
        country: String(country),
        xy: [+x, +y],
      });
    if (matches.length > 24) break;
  }
  return matches
    .sort(
      (a, b) =>
        Number(normalize(b.name) === key) - Number(normalize(a.name) === key),
    )
    .slice(0, 7);
}
async function get(path: string, params: Record<string, string>) {
  const response = await fetch(api + path + "?" + new URLSearchParams(params), {
    signal: AbortSignal.timeout(19000),
    referrerPolicy: "origin",
  });
  if (!response.ok)
    throw Error(
      "Search unavailable. Try another date or open the operator’s planner.",
    );
  return response.json();
}
export async function findPlaces(q: string): Promise<Place[]> {
  const rows = await get("geocode", { text: q.trim() });
  return rows
    .filter(
      (d: any) => d.name && Number.isFinite(d.lon) && Number.isFinite(d.lat),
    )
    .slice(0, 10)
    .map((d: any) => ({
      name: d.name,
      country: [
        d.areas?.find((a: any) => a.default && a.name !== d.name)?.name,
        d.country,
      ]
        .filter(Boolean)
        .join(", "),
      xy: [d.lon, d.lat],
      tz: d.tz,
    }));
}
export function decode(g: { points: string; precision: number }) {
  let i = 0,
    x = 0,
    y = 0;
  const out: XY[] = [],
    scale = 10 ** (g.precision ?? 6);
  function read() {
    let v = 0,
      n = 0,
      b = 0;
    do {
      if (i >= g.points.length || n > 35) throw Error("Incomplete route");
      b = g.points.charCodeAt(i++) - 63;
      v += (b & 31) * 2 ** n;
      n += 5;
    } while (b >= 32);
    return v % 2 ? -(v + 1) / 2 : v / 2;
  }
  while (i < g.points.length) {
    y += read();
    x += read();
    out.push([x / scale, y / scale]);
  }
  return out;
}
export const modeCodes: Record<Mode, string> = {
  Train:
    "HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_RAIL,REGIONAL_FAST_RAIL",
  Bus: "BUS,COACH",
  Tram: "TRAM",
  Metro: "SUBWAY",
  Walk: "WALK",
  Bicycle: "BIKE",
  Car: "CAR",
  Ferry: "FERRY",
  Flight: "AIRPLANE",
};
export const transit = (m: Mode) =>
  !["Walk", "Bicycle", "Car", "Flight"].includes(m);
type FareProduct = {
  name: string;
  amount: number;
  currency: string;
  riderCategory?: { name: string };
};
type FareTransfer = {
  rule?: string;
  effectiveFareLegProducts: FareProduct[][];
  transferProducts?: FareProduct[];
};
export function publishedFare(groups?: FareTransfer[]) {
  // Avoid quoting a transfer component as the price of an entire trip.
  if (groups?.length !== 1) return;
  const group = groups[0];
  const products =
    group.rule === "AB"
      ? group.transferProducts
      : !group.transferProducts?.length &&
          group.effectiveFareLegProducts?.length === 1
        ? group.effectiveFareLegProducts[0]
        : undefined;
  const offers = products
    ?.filter((p) => p.amount >= 0 && /^[A-Z]{3}$/.test(p.currency))
    .slice(0, 3)
    .map((p) =>
      [
        p.name,
        p.riderCategory?.name,
        new Intl.NumberFormat("en-GB", {
          style: "currency",
          currency: p.currency,
        }).format(p.amount),
      ]
        .filter(Boolean)
        .join(" "),
    );
  return offers?.length
    ? "Published fares · " + offers.join(" / ") + " · Verify with seller"
    : undefined;
}
export type Airport = [string, string, XY, number];
export function nearby(list: Airport[], p: Place) {
  return list
    .map(([code, name, xy, large]) => ({
      code,
      name,
      xy,
      large,
      km: Math.round(distance(p.xy, xy)),
    }))
    .filter((v) => v.km <= 200)
    .sort((x, y) => x.km - y.km)
    .sort(
      (x, y) => Number(y.large && y.km <= 70) - Number(x.large && x.km <= 70),
    )
    .slice(0, 6);
}
export async function routes(
  a: Place,
  b: Place,
  mode: Mode,
  date: string,
  time: string,
): Promise<Journey[]> {
  const coord = (p: Place) => p.xy[1] + "," + p.xy[0];
  const params: Record<string, string> = {
    fromPlace: coord(a),
    toPlace: coord(b),
    numItineraries: "4",
    withFares: String(transit(mode)),
    directModes: transit(mode) ? "" : modeCodes[mode],
    transitModes: transit(mode) ? modeCodes[mode] : "",
    maxDirectTime: "86400",
  };
  if (date) params.time = timeInZone(date + "T" + time, a.tz);
  const data = await get("plan", params);
  const result = transit(mode) ? data.itineraries : data.direct;
  return (result || [])
    .filter(
      (r: any) =>
        !r.legs.some((l: any) => l.cancelled) &&
        r.legs.some((l: any) => modeCodes[mode].split(",").includes(l.mode)),
    )
    .slice(0, 6)
    .map((r: any) => {
      const legs = r.legs.filter(
        (l: any) => l.mode !== "WALK" || mode === "Walk",
      );
      return {
        path: r.legs.flatMap((l: any) =>
          l.legGeometry ? decode(l.legGeometry) : [],
        ),
        price: publishedFare(r.fareTransfers),
        minutes: Math.round(r.duration / 60),
        mode,
        summary: legs
          .map(
            (l: any) =>
              l.routeShortName || l.tripShortName || l.agencyName || mode,
          )
          .join(" · "),
        start: r.startTime,
        end: r.endTime,
        lines: r.legs.map(
          (l: any) =>
            clock(l.startTime, l.from.tz) +
            " " +
            (l.routeShortName || l.mode.toLowerCase()) +
            " · " +
            (l.from.name === "START" ? a.name : l.from.name) +
            " → " +
            (l.to.name === "END" ? b.name : l.to.name) +
            " " +
            clock(l.endTime, l.to.tz),
        ),
        stops: legs
          .flatMap((l: any) =>
            (l.intermediateStops || []).map((p: any) => p.name),
          )
          .filter(Boolean),
        link: legs
          .map((l: any) => l.agencyFareUrl || l.agencyUrl)
          .find((url: any) => /^https:\/\//.test(url)),
      };
    });
}
export function ticketLink(a: Place, b: Place, mode: Mode, date: string) {
  const q = encodeURIComponent(
    [
      mode === "Flight" ? "Flights" : "Tickets for " + mode.toLowerCase(),
      "from",
      a.name,
      "to",
      b.name,
      date && "on " + date,
    ].join(" "),
  );
  return mode === "Flight"
    ? "https://www.google.com/travel/flights?q=" + q
    : "https://www.google.com/search?q=" + q + "+official+booking";
}
export function bookingSite(a: Place, b: Place, mode: Mode) {
  if (mode === "Flight")
    return ["Google Flights", "https://www.google.com/travel/flights"];
  if (mode === "Bus") return ["FlixBus", "https://www.flixbus.com/"];
  if (mode === "Ferry")
    return ["Direct Ferries", "https://www.directferries.com/"];
  if (
    [a.name, b.name].every((x) =>
      [
        "Amsterdam",
        "Brussels",
        "London",
        "Paris",
        "Rotterdam",
        "Lille",
      ].includes(x),
    )
  )
    return ["Eurostar", "https://www.eurostar.com/"];
  return ["Trainline", "https://www.thetrainline.com/"];
}
export function arc(a: XY, b: XY): XY[] {
  const dx = ((b[0] - a[0] + 540) % 360) - 180;
  return Array.from({ length: 49 }, (_, i) => {
    const k = i / 48;
    return [
      a[0] + dx * k,
      Math.min(
        84,
        a[1] + (b[1] - a[1]) * k + Math.sin(k * Math.PI) * Math.abs(dx) * 0.12,
      ),
    ];
  });
}
export async function shrink(file: File) {
  const bitmap = await createImageBitmap(file),
    size = Math.min(1280 / Math.max(bitmap.width, bitmap.height), 1),
    c = document.createElement("canvas");
  c.width = bitmap.width * size;
  c.height = bitmap.height * size;
  c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  return c.toDataURL("image/jpeg", 0.77);
}
