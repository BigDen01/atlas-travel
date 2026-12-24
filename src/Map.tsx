import { useEffect, useRef, useState } from "react";
import maplibregl, {
  type Map as GLMap,
  type GeoJSONSource,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { mapTheme } from "./mapTheme";
import { nightColors } from "./theme";
import {
  Plus,
  Minus,
  Scan,
  Layers,
  LocateFixed,
  MapPinned,
  Compass,
} from "lucide-react";
import {
  colors,
  modes,
  type Mode,
  type Trip,
  type XY,
  type Place,
  type Stop,
  type Track,
} from "./model";
import { arc, cityData } from "./services";

const empty = () => ({ type: "FeatureCollection" as const, features: [] });
const base = (): StyleSpecification => ({
  version: 8,
  sources: {
    land: {
      type: "geojson",
      data: new URL("data/land.json", document.baseURI).href,
    },
  },
  layers: [
    { id: "sea", type: "background", paint: { "background-color": "#b9dbe4" } },
    {
      id: "continent",
      type: "fill",
      source: "land",
      paint: { "fill-color": "#f5f2df", "fill-outline-color": "#b8b7a2" },
    },
  ],
});
async function details(m: GLMap) {
  const style = await fetch("https://tiles.openfreemap.org/styles/positron", {
    signal: AbortSignal.timeout(10000),
  }).then((x) => x.json());
  const colours: Record<string, string> = {
    water: "#b8dae4",
    park: "#dce8cb",
    landcover_wood: "#d6e6c8",
    landuse_residential: "#ece8d9",
    building: "#dedacf",
    waterway: "#a3d2df",
    boundary_2: "#a7a18f",
    boundary_3: "#b3b3a6",
    highway_major_inner: "#fffdf6",
    highway_motorway_inner: "#f5dfaa",
  };
  style.layers = style.layers
    .filter((l: any) => l.id !== "background")
    .map((l: any) => {
      if (colours[l.id]) l.paint[l.type + "-color"] = colours[l.id];
      if (l.type === "symbol" && l.paint?.["text-color"]) {
        l.paint["text-color"] = l.id.includes("water")
          ? "#507d8c"
          : l.id.includes("country")
            ? "#677b69"
            : "#586163";
        l.paint["text-halo-color"] = "#f9f9ee";
        if (
          l.id.startsWith("label_city") ||
          l.id === "label_town" ||
          l.id === "label_state" ||
          l.id === "label_village"
        )
          l.minzoom = 8;
      }
      if (l.id.startsWith("label_country")) l.maxzoom = 4;
      return l;
    });
  const b = base();
  m.setStyle(
    {
      ...style,
      sources: { ...b.sources, ...style.sources },
      layers: [...b.layers, ...style.layers],
    },
    { diff: false },
  );
}
export type Line = {
  mode: Mode | "GPS";
  pending?: boolean;
  path: XY[];
  kind: "track" | "approx" | "rail" | "route" | "air";
};
export function useLines(stops: Stop[], world?: Trip[]) {
  const [rails, setRails] = useState<{
    signature: string;
    paths: (XY[] | null)[];
  }>({ signature: "", paths: [] });
  const pairs = (world ? world.map((t) => t.stops) : [stops]).flatMap((group) =>
    group.slice(1).map((s, i) => ({ s, a: group[i].xy, b: s.xy })),
  );
  const signature = JSON.stringify(
    pairs.map(({ s, a, b }) =>
      !s.journey?.path.length && s.mode === "Train" ? [a, b] : null,
    ),
  );
  useEffect(() => {
    const legs = JSON.parse(signature);
    if (!legs.some(Boolean)) return;
    const w = new Worker(new URL("./rail.worker.ts", import.meta.url), {
      type: "module",
    });
    w.onmessage = (e) => {
      setRails({ signature, paths: e.data.paths });
      w.terminate();
    };
    w.postMessage({ id: signature, legs });
    return () => w.terminate();
  }, [signature]);
  return pairs.map(({ s, a, b }, i): Line => {
    const mode = s.mode;
    if (s.journey?.path.length)
      return {
        mode,
        path: s.journey.path,
        kind: mode === "Flight" ? "air" : "route",
      };
    if (mode === "Flight") return { mode, path: arc(a, b), kind: "air" };
    if (mode === "Train" && rails.signature !== signature)
      return { mode, path: [a, b], kind: "approx", pending: true };
    if (rails.signature === signature && rails.paths[i])
      return { mode, path: rails.paths[i]!, kind: "rail" };
    return { mode, path: [a, b], kind: "approx" };
  });
}
type Props = {
  dark: boolean;
  stops: Stop[];
  lines: Line[];
  tracks: Track[];
  selected: number;
  onSelect: (index: number) => void;
  world?: Trip[];
  onPlace?: (p: Place) => void;
  onWorld?: (t: Trip) => void;
  focus?: Place;
  notify: (s: string) => void;
  hidden?: boolean;
};
export default function AtlasMap(props: Props) {
  const { stops, lines, tracks, selected, world, focus } = props;
  const palette = props.dark ? nightColors : colors;
  const applyTheme = useRef<((dark: boolean) => void) | undefined>(undefined);
  useEffect(() => {
    applyTheme.current?.(props.dark);
  }, [props.dark]);
  const wrap = useRef<HTMLDivElement>(null),
    map = useRef<GLMap | null>(null),
    ref = useRef(props);
  ref.current = props;
  const [epoch, update] = useState(0),
    [basic, setBasic] = useState(!navigator.onLine),
    [layerOpen, setLayer] = useState(false),
    [failed, setFailed] = useState(false);
  const [labelData, setLabelData] = useState<
    { name: string; xy: XY; rank: number }[]
  >([]);
  const [drawAt, setDraw] = useState(0);
  function fit(m = map.current, animate = true) {
    if (!m) return;
    const { stops, world, tracks } = ref.current;
    const points = (world ? world.flatMap((t) => t.stops) : stops).map(
      (s) => s.xy,
    );
    for (const line of ref.current.lines)
      for (const p of line.path) points.push(p);
    for (const t of tracks)
      for (const p of t.parts)
        points.push(
          ...p.filter(
            (_, i) => i % Math.max(1, Math.floor(p.length / 300)) === 0,
          ),
          p[p.length - 1],
        );
    if (!points.length) {
      m.easeTo({
        center: [8.2, 48.7],
        zoom: world ? 1.25 : 4,
        duration: animate ? 550 : 0,
      });
      return;
    }
    const bounds = points.reduce(
      (box, p) => box.extend(p),
      new maplibregl.LngLatBounds(points[0], points[0]),
    );
    const small = m.getContainer().clientWidth < 560,
      short = m.getContainer().clientHeight < 400;
    m.fitBounds(bounds, {
      padding: {
        left: small ? 42 : 88,
        right: small ? 70 : 122,
        top: short ? 78 : 115,
        bottom: short ? 65 : 94,
      },
      maxZoom: points.length === 1 ? 11 : 14,
      duration: animate ? 550 : 0,
    });
  }
  useEffect(() => {
    if (!wrap.current) return;
    let m: GLMap;
    try {
      m = new maplibregl.Map({
        container: wrap.current,
        style: base(),
        center: [4, 50.5],
        zoom: 5,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        renderWorldCopies: true,
      });
    } catch {
      setFailed(true);
      return;
    }
    map.current = m;
    m.touchZoomRotate.disableRotation();

    const resizer = new ResizeObserver(() => {
      if (m.getContainer().clientHeight) {
        m.resize();
        fit(m, false);
      }
    });
    resizer.observe(wrap.current);
    m.on("style.load", () => {
      m.addSource("rivers", { type: "geojson", data: empty() });
      m.addLayer({
        id: "streams",
        type: "line",
        source: "rivers",
        maxzoom: 8,
        paint: {
          "line-color": "#93c6d4",
          "line-width": 1.1,
          "line-opacity": 0.85,
        },
      });
      fetch("./data/rivers.json")
        .then((r) => r.json())
        .then((coords) =>
          (m.getSource("rivers") as GeoJSONSource)?.setData({
            type: "Feature",
            properties: {},
            geometry: { type: "MultiLineString", coordinates: coords },
          }),
        )
        .catch(() => {});
      m.addSource("travel", { type: "geojson", data: empty() });
      for (const [key, size, color] of [
        ["halo", 8, "#fffdf7"],
        ["journey", 4.3, "#d45329"],
      ] as const) {
        m.addLayer({
          id: key,
          type: "line",
          source: "travel",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": key === "halo" ? color : ["get", "color"],
            "line-width": size,
            "line-opacity": key === "halo" ? 0.92 : 1,
          },
        });
      }
      m.addLayer({
        id: "estimate",
        type: "line",
        source: "travel",
        filter: ["in", "kind", "approx", "air"],
        paint: {
          "line-color": "#fffdf7",
          "line-width": 5,
          "line-dasharray": [1, 2],
        },
      });
      applyTheme.current = mapTheme(m);
      applyTheme.current(ref.current.dark);
      update((n) => n + 1);
    });
    let frame = 0;
    m.on("move", () => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          setDraw((a) => a + 1);
          frame = 0;
        });
    });
    m.on("click", (e) => {
      if ((e.originalEvent.target as HTMLElement).closest("button")) return;
      ref.current.onPlace?.({
        name: "Map pin",
        country: e.lngLat.lat.toFixed(4) + ", " + e.lngLat.lng.toFixed(4),
        xy: e.lngLat.wrap().toArray(),
      });
    });
    fit(m, false);
    cityData()
      .then((rows) =>
        setLabelData(
          rows.map(([name, , x, y, rank]) => ({
            name: String(name),
            xy: [+x, +y],
            rank: +rank,
          })),
        ),
      )
      .catch(() => {});
    const offline = () => setBasic(true),
      online = () => setBasic(false);
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      resizer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
      applyTheme.current = undefined;
      map.current = null;
      m.remove();
    };
  }, []);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (basic) {
      m.setStyle(base(), { diff: false });
      return;
    }
    details(m).catch(() => setBasic(true));
  }, [basic]);
  const locations = world
    ? world.flatMap((t) => t.stops.map((s) => ({ ...s, trip: t })))
    : stops.map((s) => ({ ...s, trip: undefined }));
  const extent = JSON.stringify([
    locations.map((l) => l.xy),
    tracks.map((t) => t.id),
    !!world,
    lines.map((l) => l.path.length),
  ]);
  useEffect(() => {
    fit(map.current, false);
  }, [extent, props.hidden]);
  useEffect(() => {
    const m = map.current;
    if (!m || !epoch) return;
    const paths = lines.slice();
    for (const t of tracks)
      for (const path of t.parts)
        if (path.length > 1) paths.push({ path, kind: "track", mode: "GPS" });
    (m.getSource("travel") as GeoJSONSource)?.setData({
      type: "FeatureCollection",
      features: paths.map((l) => ({
        type: "Feature",
        properties: { kind: l.kind, color: palette[l.mode] },
        geometry: { type: "LineString", coordinates: l.path },
      })),
    });
    const pins = locations.map((s, i) => {
      const el = document.createElement("button");
      el.className =
        "mapmarker" +
        (!world && i === selected ? " active" : "") +
        (world ? " small" : "");
      el.title = s.name;
      el.setAttribute("aria-label", "View " + s.name);
      const b = document.createElement("b"),
        label = document.createElement("span");
      b.textContent = world ? "•" : String(i + 1);
      label.textContent = s.name;
      el.append(b, label);
      el.onclick = (e) => {
        e.stopPropagation();
        if (s.trip) ref.current.onWorld?.(s.trip);
        else ref.current.onSelect(i);
      };
      return new maplibregl.Marker({ element: el }).setLngLat(s.xy).addTo(m);
    });
    if (focus) {
      pins.push(
        new maplibregl.Marker({ color: props.dark ? "#88dbc1" : "#125448" })
          .setLngLat(focus.xy)
          .addTo(m),
      );
    }
    const reflow = () =>
      pins.slice(0, locations.length).forEach((pin, i) => {
        const point = m.project(locations[i].xy),
          node = pin.getElement();
        node.classList.toggle(
          "flip",
          point.x >
            m.getContainer().clientWidth -
              Math.min(190, node.lastElementChild!.clientWidth + 62) &&
            point.x > 150,
        );
      });
    reflow();
    m.on("move", reflow);
    return () => {
      m.off("move", reflow);
      pins.forEach((p) => p.remove());
    };
  }, [
    epoch,
    palette,
    extent,
    selected,
    JSON.stringify(lines),
    tracks,
    focus,
    locations.map((s) => s.name).join("/"),
  ]);
  useEffect(() => {
    if (focus)
      map.current?.flyTo({ center: focus.xy, zoom: 13, duration: 650 });
  }, [focus]);
  const mapRef = map.current,
    labels: { x: number; y: number; name: string }[] = [];
  if (mapRef && drawAt >= 0 && labelData.length) {
    const z = mapRef.getZoom();
    if (z < 8 || basic) {
      const bounds = mapRef.getBounds(),
        points = locations.map((l) => mapRef.project(l.xy));
      for (const c of labelData) {
        if (
          c.rank > z + 1 ||
          !bounds.contains(c.xy) ||
          locations.some((p) => c.name === p.name)
        )
          continue;
        const { x, y } = mapRef.project(c.xy);
        if (
          x < 32 ||
          y < 15 ||
          x > mapRef.getContainer().clientWidth - 32 ||
          y > mapRef.getContainer().clientHeight - 18
        )
          continue;
        if (
          points.some(
            (p) => Math.abs(p.y - y) < 34 && x > p.x - 110 && x < p.x + 135,
          ) ||
          labels.some((l) => Math.abs(l.y - y) < 30 && Math.abs(x - l.x) < 92)
        )
          continue;
        labels.push({ x, y, name: c.name });
        if (labels.length >= 48) break;
      }
    }
  }
  return (
    <>
      <div className="mapcanvas" ref={wrap} />
      <div className="geolabels">
        {labels.map((l, i) => (
          <span key={i} style={{ left: l.x, top: l.y }}>
            {l.name}
          </span>
        ))}
      </div>
      {failed && (
        <div className="mapfailure">
          The interactive map needs WebGL. Your itinerary is still available.
        </div>
      )}
      <div className="tools">
        <button
          title="Map style"
          aria-label="Map style"
          onClick={() => setLayer(!layerOpen)}
        >
          <Layers />
        </button>
        {layerOpen && (
          <div className="layerMenu">
            <button
              onClick={() => {
                setBasic(false);
                setLayer(false);
              }}
            >
              Street detail {basic ? "" : "✓"}
            </button>
            <button
              onClick={() => {
                setBasic(true);
                setLayer(false);
              }}
            >
              Atlas overview {basic ? "✓" : ""}
            </button>
          </div>
        )}
        <button title="Fit trip" aria-label="Fit trip" onClick={() => fit()}>
          <Scan />
        </button>
        <button
          title="Find me"
          aria-label="Find me"
          onClick={() =>
            navigator.geolocation?.getCurrentPosition(
              ({ coords: c }) =>
                map.current?.flyTo({
                  center: [c.longitude, c.latitude],
                  zoom: 13,
                }),
              () =>
                props.notify(
                  "Location unavailable. Allow location access to center the map.",
                ),
            )
          }
        >
          <LocateFixed />
        </button>
        <div>
          <button
            title="Zoom in"
            aria-label="Zoom in"
            onClick={() => map.current?.zoomIn()}
          >
            <Plus />
          </button>
          <button
            title="Zoom out"
            aria-label="Zoom out"
            onClick={() => map.current?.zoomOut()}
          >
            <Minus />
          </button>
        </div>
      </div>
      <div className="credits">
        <a target="_blank" rel="noreferrer" href="https://openfreemap.org/">
          OpenFreeMap
        </a>{" "}
        ·{" "}
        <a target="_blank" rel="noreferrer" href="https://openmaptiles.org/">
          OpenMapTiles
        </a>{" "}
        ·{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap
        </a>
      </div>
      {(lines.length > 0 || tracks.length > 0) && (
        <div className="mapfoot" aria-label="Route legend">
          {modes
            .filter((mode) => lines.some((l) => l.mode === mode))
            .map((mode) => (
              <span key={mode}>
                <i style={{ background: palette[mode] }} />
                {mode}
              </span>
            ))}
          {!!tracks.length && (
            <span>
              <i style={{ background: palette.GPS }} />
              GPS
            </span>
          )}
          {lines.some((l) => l.kind === "rail") && (
            <small>Estimated rail path</small>
          )}
          {lines.some((l) => l.kind === "air" || l.kind === "approx") && (
            <small>Dashed ≈ estimate</small>
          )}
        </div>
      )}
    </>
  );
}
