import { railway } from "./rail";
import type { XY } from "./model";
const routing = fetch(new URL("../data/rail.json", self.location.href))
  .then((r) => r.json())
  .then(railway);
self.onmessage = async ({ data: { id, legs } }) => {
  try {
    const trace = await routing;
    postMessage({
      id,
      paths: legs.map((v: [XY, XY] | null) => (v ? trace(...v) : null)),
    });
  } catch {
    postMessage({ id, paths: [] });
  }
};
