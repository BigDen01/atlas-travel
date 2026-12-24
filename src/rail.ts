import { distance, lengthKm, type XY } from "./model";
type Node = { p: XY; e: Edge[] };
type Edge = { to: Node; km: number; points: XY[] };
export function railway(lines: XY[][]) {
  const nodes = new Map<string, Node>();
  function at(p: XY) {
    const key = p.join(",");
    if (!nodes.has(key)) nodes.set(key, { p, e: [] });
    return nodes.get(key)!;
  }
  for (const line of lines) {
    const a = at(line[0]),
      b = at(line.at(-1)!),
      km = lengthKm(line);
    a.e.push({ to: b, km, points: line });
    b.e.push({ to: a, km, points: line.slice().reverse() });
  }
  const closest = (p: XY) => {
    let best = 20,
      chosen: Node | undefined;
    for (const n of nodes.values()) {
      if (Math.abs(n.p[1] - p[1]) > 0.19) continue;
      const d = distance(n.p, p);
      if (d < best) {
        best = d;
        chosen = n;
      }
    }
    return chosen;
  };
  return (start: XY, end: XY) => {
    const a = closest(start),
      b = closest(end);
    if (!a || !b || a === b) return;
    const costs = new Map<Node, number>([[a, 0]]),
      parent = new Map<Node, { node: Node; edge: Edge }>();
    const open = new Set<Node>([a]);
    while (open.size) {
      let current = a,
        min = Infinity;
      for (const n of open) {
        const cost = costs.get(n)! + distance(n.p, b.p);
        if (cost < min) {
          min = cost;
          current = n;
        }
      }
      if (current === b) {
        if (costs.get(b)! > 2.7 * distance(start, end)) return;
        const parts: XY[][] = [];
        let node: Node = b;
        while (node !== a) {
          const via = parent.get(node)!;
          parts.push(via.edge.points);
          node = via.node;
        }
        return [start, ...parts.reverse().flat(), end];
      }
      open.delete(current);
      for (const edge of current.e) {
        const next = costs.get(current)! + edge.km;
        if (next < (costs.get(edge.to) ?? Infinity)) {
          costs.set(edge.to, next);
          parent.set(edge.to, { node: current, edge });
          open.add(edge.to);
        }
      }
    }
  };
}
