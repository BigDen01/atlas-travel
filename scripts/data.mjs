// Build local search, offline rivers and a simplified European rail graph from Natural Earth.
import fs from "node:fs";
const input = async (id, file) => {
  const path = ".qa/" + id + ".json";
  fs.mkdirSync(".qa", { recursive: true });
  if (!fs.existsSync(path)) {
    const response = await fetch(
      "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_" +
        file +
        ".geojson",
    );
    if (!response.ok) throw Error("Unable to download " + file);
    fs.writeFileSync(path, await response.text());
  }
  return JSON.parse(fs.readFileSync(path)).features;
};
const write = (file, data) =>
  fs.writeFileSync("public/data/" + file + ".json", JSON.stringify(data));
const round = (x) => Math.round(x * 10000) / 10000;
let cities = (await input("cities", "populated_places_simple"))
  .map((f) => f.properties)
  .sort((a, b) => b.pop_max - a.pop_max);
write(
  "cities",
  cities.map((c) => [
    c.name,
    c.adm0name,
    round(c.longitude),
    round(c.latitude),
    c.scalerank,
    c.nameascii,
  ]),
);
let lines = [];
for (let f of await input("rails", "railroads")) {
  if (f.properties.continent !== "Europe") continue;
  for (let line of f.geometry.type === "LineString"
    ? [f.geometry.coordinates]
    : f.geometry.coordinates) {
    let prev = null,
      out = [];
    line.forEach(([x, y], i) => {
      if (
        prev &&
        i !== line.length - 1 &&
        Math.hypot((x - prev[0]) * 0.65, y - prev[1]) < 0.009
      )
        return;
      out.push([round(x), round(y)]);
      prev = [x, y];
    });
    if (out.length > 1) lines.push(out);
  }
}
write("rail", lines);
let rivers = [];
for (let f of await input("river", "rivers_lake_centerlines")) {
  if (f.properties.scalerank > 6) continue;
  for (let line of f.geometry.type === "LineString"
    ? [f.geometry.coordinates]
    : f.geometry.coordinates) {
    let [x, y] = line[0];
    if (x < -14 || x > 36 || y < 35 || y > 65) continue;
    rivers.push(line.map((c) => c.map(round)));
  }
}
write("rivers", rivers);
