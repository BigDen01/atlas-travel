import type { Map as GLMap } from "maplibre-gl";

// A single set of paint overrides works on both the offline atlas and the online street layer.
const fills: Record<string, string> = {
  continent: "#25373b",
  park: "#233e37",
  landcover_wood: "#224039",
  water: "#112c40",
  landuse_residential: "#2d3d42",
  building: "#37484b",
  landcover_glacier: "#455860",
  landcover_ice_shelf: "#3b515e",
};
const lines: Record<string, string> = {
  streams: "#356176",
  waterway: "#356176",
  boundary_2: "#768885",
  boundary_3: "#506063",
  boundary_disputed: "#738381",
  highway_major_inner: "#4d6062",
  highway_motorway_inner: "#73614f",
  highway_motorway_bridge_inner: "#73614f",
  highway_motorway_subtle: "#49443e",
  railway: "#526368",
  railway_dashline: "#283b40",
  halo: "#0c1e25",
  estimate: "#0c1e25",
};

export function mapTheme(m: GLMap) {
  const overrides: { id: string; key: string; day: unknown; night: string }[] =
    [];
  function change(id: string, key: string, night: string) {
    overrides.push({ id, key, day: m.getPaintProperty(id, key), night });
  }
  for (const { id, type } of m.getStyle().layers) {
    if (id === "journey") continue;
    if (type === "background") change(id, "background-color", "#112c40");
    if (type === "fill") {
      change(id, "fill-color", fills[id] ?? "#344449");
      if (m.getPaintProperty(id, "fill-outline-color"))
        change(id, "fill-outline-color", "#475b5c");
    }
    if (type === "line")
      change(
        id,
        "line-color",
        lines[id] ?? (id.includes("casing") ? "#243638" : "#415357"),
      );
    if (type === "symbol" && m.getPaintProperty(id, "text-color")) {
      change(
        id,
        "text-color",
        id.includes("water")
          ? "#87b9d1"
          : id.includes("country")
            ? "#93b4aa"
            : "#c7d2ce",
      );
      change(id, "text-halo-color", "#17292e");
    }
  }
  let active = false;
  return (dark: boolean) => {
    if (active === dark) return;
    active = dark;
    for (const { id, key, day, night } of overrides) {
      m.setPaintProperty(id, key, dark ? night : day);
    }
  };
}
