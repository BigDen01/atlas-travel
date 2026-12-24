import { useEffect, useState } from "react";
import { Download, Maximize2 } from "lucide-react";
import {
  colors,
  modes,
  lengthKm,
  type Trip,
  type Track,
  type XY,
} from "./model";
import type { Line } from "./Map";
import { Dialog } from "./Forms";

type Area = { geometry: { type: string; coordinates: any } };
let land: Promise<Area[]> | undefined;
const sea = "#bcdae1",
  ink = "#103f39",
  paper = "#fcf9ee";
const mercator = (lat: number) =>
  (180 / Math.PI) *
  Math.asinh(Math.tan((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180));

export function longitudeCenter(points: XY[]) {
  const xs = points
    .map((p) => ((p[0] % 360) + 360) % 360)
    .sort((a, b) => a - b);
  let max = -1,
    center = 0;
  xs.forEach((x, i) => {
    const next = xs[i + 1] ?? xs[0] + 360;
    if (next - x > max) {
      max = next - x;
      center = ((next + x + 360) / 2) % 360;
    }
  });
  return center;
}

export async function render(
  trips: Trip[],
  lines: Line[],
  tracks: Track[],
  completed: boolean,
  mapOnly = false,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 2000;
  canvas.height = 1500;
  const c = canvas.getContext("2d")!;
  const areas = await (land ??= fetch("./data/land.json")
    .then((r) => r.json())
    .then((d) => d.features)
    .catch((e) => {
      land = undefined;
      throw e;
    }));
  await Promise.all([
    document.fonts.load("500 64px Lora"),
    document.fonts.load("600 28px Figtree"),
  ]);
  const text = (
    s: string,
    x: number,
    y: number,
    size: number,
    serif = false,
    align: CanvasTextAlign = "left",
    color = ink,
  ) => {
    c.fillStyle = color;
    c.font = serif
      ? "500 " + size + "px Lora, Georgia"
      : "600 " + size + "px Figtree, sans-serif";
    c.textAlign = align;
    c.fillText(s, x, y);
  };
  const all = lines.slice();
  for (const track of tracks)
    for (const path of track.parts)
      if (path.length > 1) all.push({ path, mode: "GPS", kind: "track" });
  const stops = trips.flatMap((t) => t.stops);
  const points = stops.map((s) => s.xy).concat(all.flatMap((l) => l.path));
  if (!points.length) throw Error("No routes");
  const center = longitudeCenter(points);
  const lon = (x: number) => center + ((x - center + 1080 + 180) % 360) - 180;
  let west = Infinity,
    east = -Infinity,
    north = -Infinity,
    south = Infinity;
  for (const [x, y] of points) {
    west = Math.min(west, lon(x));
    east = Math.max(east, lon(x));
    north = Math.max(north, mercator(y));
    south = Math.min(south, mercator(y));
  }
  const scale = Math.min(
    1470 / Math.max(0.1, east - west),
    856 / Math.max(0.1, north - south),
  );
  const px = (x: number) => 1000 + (x - (east + west) / 2) * scale;
  const py = (y: number) => 760 - (mercator(y) - (north + south) / 2) * scale;
  const dot = (x: number, y: number, r: number, color: string) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };
  c.fillStyle = paper;
  c.fillRect(0, 0, 2000, 1500);
  c.strokeStyle = ink;
  c.lineWidth = 2;
  c.strokeRect(21, 21, 1958, 1458);
  const dates = trips
    .map((t) => t.date.slice(0, 4))
    .filter(Boolean)
    .sort();
  const years = Array.from(new Set([dates[0], dates.at(-1)]))
    .filter(Boolean)
    .join(" – ");
  text(
    "A T L A S    /    " +
      (completed ? "COMPLETED TRIPS" : "TRAVEL WRAP") +
      (years ? "    ·    " + years : ""),
    74,
    89,
    25,
  );
  text("My travels", 70, 182, 82, true);
  const count = new Set(
    stops.map((s) => s.name + "|" + s.xy.map((v) => v.toFixed(3)).join()),
  ).size;
  const km = Math.round(lines.reduce((sum, l) => sum + lengthKm(l.path), 0));
  const stats = [
    [String(trips.length), trips.length === 1 ? "TRIP" : "TRIPS"],
    [String(count), count === 1 ? "PLACE" : "PLACES"],
    [km.toLocaleString("en-GB"), "ROUTE KM"],
  ];
  stats.forEach(([n, label], i) => {
    const x = [1050, 1330, 1740][i];
    text(n, x, 132, 61, true, "center");
    text(label, x, 178, 23, false, "center");
  });
  c.save();
  c.beginPath();
  c.rect(62, 231, 1876, 1058);
  c.clip();
  c.fillStyle = sea;
  c.fillRect(62, 231, 1876, 1058);
  c.lineJoin = "round";
  c.lineCap = "round";
  for (let offset = -360; offset <= 720; offset += 360) {
    if (px(-180 + offset) > 1940 || px(180 + offset) < 60) continue;
    for (const { geometry: g } of areas) {
      const polygons: XY[][][] =
        g.type === "Polygon" ? [g.coordinates] : g.coordinates;
      for (const poly of polygons) {
        c.beginPath();
        for (const ring of poly) {
          ring.forEach(([x, y], i) =>
            i
              ? c.lineTo(px(x + offset), py(y))
              : c.moveTo(px(x + offset), py(y)),
          );
          c.closePath();
        }
        c.fillStyle = "#f1eed9";
        c.fill("evenodd");
        c.lineWidth = 1.6;
        c.strokeStyle = "#b9b9a4";
        c.stroke();
      }
    }
  }
  c.beginPath();
  const step =
    [0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 30, 60].find(
      (v) => v * scale > 145,
    ) ?? 60;
  for (
    let x = Math.floor(((east + west) / 2 - 940 / scale) / step) * step;
    px(x) < 1940;
    x += step
  ) {
    c.moveTo(px(x), 230);
    c.lineTo(px(x), 1290);
  }
  for (let y = -Math.floor(85 / step) * step; y <= 85; y += step) {
    if (py(y) < 230 || py(y) > 1290) continue;
    c.moveTo(60, py(y));
    c.lineTo(1940, py(y));
  }
  c.lineWidth = 1.3;
  c.strokeStyle = "#20443d22";
  c.stroke();
  for (const halo of [true, false])
    for (const l of all) {
      c.beginPath();
      let last = Infinity;
      for (const [x, y] of l.path) {
        const a = lon(x);
        Math.abs(last - a) > 180
          ? c.moveTo(px(a), py(y))
          : c.lineTo(px(a), py(y));
        last = a;
      }
      c.lineWidth = halo ? 15 : 9;
      c.strokeStyle = halo ? paper : colors[l.mode];
      c.setLineDash(l.kind === "air" || l.kind === "approx" ? [17, 15] : []);
      c.stroke();
    }
  c.setLineDash([]);
  const pins = stops.map((s) => ({
    x: px(lon(s.xy[0])),
    y: py(s.xy[1]),
    name: s.name,
  }));
  for (const { x, y } of pins) {
    dot(x, y, 17, paper);
    dot(x, y, 13, ink);
    dot(x, y, 5, paper);
  }
  const boxes: number[][] = pins.map((p) => [
    p.x - 17,
    p.y - 17,
    p.x + 17,
    p.y + 17,
  ]);
  c.font = "600 31px Figtree, sans-serif";
  const used = new Set<string>();
  for (const p of pins) {
    const { x, y, name } = p;
    if (used.has(name + "-" + x + "-" + y)) continue;
    used.add(name + "-" + x + "-" + y);
    const label = name.length > 29 ? name.slice(0, 28) + "…" : name;
    const w = c.measureText(label).width + 30;
    for (const [a, b] of [
      [x + 24, y - 26],
      [x - w - 24, y - 26],
      [x - w / 2, y - 80],
      [x - w / 2, y + 28],
    ]) {
      if (
        a < 73 ||
        a + w > 1927 ||
        b < 241 ||
        b + 52 > 1278 ||
        boxes.some(
          ([l, t, r, d]) =>
            l < a + w + 5 && r > a - 5 && t < b + 57 && d > b - 5,
        )
      )
        continue;
      c.fillStyle = paper;
      c.beginPath();
      c.roundRect(a, b, w, 52, 9);
      c.fill();
      text(label, a + 15, b + 37, 31);
      boxes.push([a, b, a + w, b + 52]);
      break;
    }
  }
  c.restore();
  c.strokeStyle = ink;
  c.lineWidth = 1.5;
  c.strokeRect(62, 231, 1876, 1058);
  const types = ([...modes, "GPS"] as const).filter((m) =>
    all.some((l) => l.mode === m),
  );
  c.font = "600 29px Figtree, sans-serif";
  const span = types.map((m) => c.measureText(m).width + 101);
  let left = 1000 - span.reduce((a, b) => a + b, 0) / 2 + 15;
  types.forEach((m, i) => {
    c.fillStyle = colors[m];
    c.fillRect(left, 1354, 47, 8);
    text(m, left + 61, 1367, 29);
    left += span[i];
  });
  text(
    "Route distances are approximate  ·  Dashed lines indicate estimates",
    70,
    1440,
    22,
    false,
    "left",
    "#50665d",
  );
  text(
    "Atlas   /   Natural Earth  ·  Transitous  ·  OurAirports",
    1930,
    1440,
    22,
    false,
    "right",
    "#50665d",
  );
  const output = mapOnly ? document.createElement("canvas") : canvas;
  if (mapOnly) {
    output.width = 1876;
    output.height = 1166;
    output
      .getContext("2d")!
      .drawImage(canvas, 62, 231, 1876, 1166, 0, 0, 1876, 1166);
  }
  return new Promise<Blob>((resolve, reject) =>
    output.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error("Image unavailable"))),
      "image/png",
    ),
  );
}

export function Wrap({
  trips,
  lines,
  tracks,
  completed,
}: {
  trips: Trip[];
  lines: Line[];
  tracks: Track[];
  completed: boolean;
}) {
  const [url, setUrl] = useState(""),
    [large, show] = useState(false),
    [error, fail] = useState(false);
  const signature = JSON.stringify([
    trips.map((t) => [t.id, t.date, t.stops.map((s) => [s.xy, s.name])]),
    lines,
    tracks.map((t) => t.id),
    completed,
  ]);
  useEffect(() => {
    let active = true,
      src = "";
    setUrl("");
    fail(false);
    if (!lines.some((l) => l.pending))
      render(trips, lines, tracks, completed)
        .then((blob) => {
          if (active) {
            src = URL.createObjectURL(blob);
            setUrl(src);
          }
        })
        .catch(() => {
          if (active) fail(true);
        });
    return () => {
      active = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [signature]);
  const download = (
    <a href={url} download="Atlas-travel-wrap.png" className="primary">
      <Download />
      Download PNG
    </a>
  );
  if (!url)
    return (
      <p role="status">
        {error
          ? "No map to download. Include a stop or a saved GPS route and check the offline map."
          : "Drawing your wrap…"}
      </p>
    );
  return (
    <>
      <button
        aria-label="Preview travel wrap"
        className="previewWrap"
        onClick={() => show(true)}
      >
        <img
          className="postcard"
          src={url}
          alt="Travel wrap with all selected routes"
        />
      </button>
      <div className="wrapfile">
        {download}
        <button
          className="outline"
          aria-label="Enlarge travel wrap"
          onClick={() => show(true)}
        >
          <Maximize2 />
        </button>
      </div>
      {large && (
        <Dialog title="Travel wrap" close={() => show(false)}>
          <img className="postcard" src={url} alt="Travel wrap" />
          <div className="wrapfile">{download}</div>
        </Dialog>
      )}
    </>
  );
}
