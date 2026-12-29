import {
  PDFDocument,
  PDFHexString,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {
  type Trip,
  type Item,
  activityLinks,
  colors,
  days,
  dateAt,
  fmt,
  lengthKm,
  duration,
} from "./model";
import { render } from "./Wrap";
import type { Line } from "./Map";

function hex(s: string) {
  const n = parseInt(s.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}
const pine = "#104d40",
  ink = "#1c3530",
  muted = "#526961",
  rust = "#b74120";
export async function itinerary(trip: Trip, lines: Line[]) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(trip.title + " - Itinerary");
  pdf.setCreator("Atlas");
  pdf.registerFontkit(fontkit);
  const load = async (path: string) => {
    const res = await fetch(path);
    if (!res.ok)
      throw Error(
        "Font unavailable. Reopen Atlas online once, then try again.",
      );
    return pdf.embedFont(await res.arrayBuffer(), { subset: true });
  };
  const [body, bold, title] = await Promise.all([
    load(
      new URL(
        "../node_modules/@fontsource/figtree/files/figtree-latin-400-normal.woff",
        import.meta.url,
      ).href,
    ),
    load(
      new URL(
        "../node_modules/@fontsource/figtree/files/figtree-latin-700-normal.woff",
        import.meta.url,
      ).href,
    ),
    load(
      new URL(
        "../node_modules/@fontsource/lora/files/lora-latin-500-normal.woff",
        import.meta.url,
      ).href,
    ),
  ]);
  const sets = new Map(
    [body, bold, title].map((f) => [f, new Set(f.getCharacterSet())]),
  );
  const scratch = document.createElement("canvas"),
    ctx = scratch.getContext("2d")!;
  const face = (f: PDFFont, n: number) =>
    (f === bold ? "700 " : f === title ? "500 " : "400 ") +
    n +
    "px " +
    (f === title ? "Lora" : "Figtree") +
    ",sans-serif";
  const supported = (s: string, f: PDFFont) =>
    Array.from(s).every((ch) => sets.get(f)!.has(ch.codePointAt(0)!));
  const width = (s: string, f: PDFFont, n: number) => {
    if (supported(s, f)) return f.widthOfTextAtSize(s, n);
    ctx.font = face(f, n);
    return ctx.measureText(s).width;
  };
  let page: PDFPage,
    y = 0;
  async function text(
    s: string,
    x: number,
    top: number,
    n: number,
    f = body,
    color = ink,
  ) {
    if (supported(s, f)) {
      page.drawText(s, {
        x,
        y: 842 - top,
        size: n,
        font: f,
        color: hex(color),
      });
      return;
    }
    // Use the browser's local fallback fonts for place names beyond the bundled Latin alphabet.
    scratch.width = Math.ceil(width(s, f, n) * 4) + 16;
    scratch.height = Math.ceil(n * 7);
    ctx.font = face(f, n * 4);
    ctx.fillStyle = color;
    ctx.fillText(s, 6, n * 5);
    const img = await pdf.embedPng(scratch.toDataURL());
    page.drawImage(img, {
      x: x - 1.5,
      y: 842 - top - (scratch.height / 4 - n * 1.25),
      width: scratch.width / 4,
      height: scratch.height / 4,
    });
  }
  const rule = (top: number) =>
    page.drawLine({
      start: { x: 42, y: 842 - top },
      end: { x: 553, y: 842 - top },
      thickness: 0.7,
      color: hex("#ccd6ce"),
    });
  async function next() {
    page = pdf.addPage([595, 842]);
    y = 79;
    await text("A T L A S    /    I T I N E R A R Y", 42, 40, 10, bold, pine);
    await text("Travel plan", 490, 40, 11, body, muted);
    rule(54);
    rule(798);
    await text(
      "Atlas   /   Natural Earth   ·   Transitous   ·   OurAirports",
      42,
      818,
      9,
      body,
      muted,
    );
  }
  const space = async (n: number) => {
    if (y + n > 788) await next();
  };
  async function paragraph(
    value: string,
    x = 42,
    n = 12,
    f = body,
    color = ink,
    link?: URL,
  ) {
    const max = 550 - x;
    // Encode the URL once, including when the text wraps over several lines.
    const uri =
      link &&
      PDFHexString.of(
        Array.from(new TextEncoder().encode(link.href), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join(""),
      );
    let line = "";
    async function flush() {
      if (!line) return;
      await space(n + 5);
      await text(line, x, y + n, n, f, color);
      if (uri) {
        const right = x + width(line, f, n);
        const baseline = 842 - y - n;
        page.drawLine({
          start: { x, y: baseline - 2 },
          end: { x: right, y: baseline - 2 },
          color: hex(color),
          thickness: 0.5,
        });
        const annotation = pdf.context.obj({
          Type: "Annot",
          Subtype: "Link",
          Rect: [x, baseline - 3, right, baseline + n],
          Border: [0, 0, 0],
          A: { S: "URI", URI: uri },
        });
        page.node.addAnnot(pdf.context.register(annotation));
      }
      y += n + 5;
      line = "";
    }
    for (const word of value.trim().split(/\s+/)) {
      if (width(line + " " + word, f, n) > max) await flush();
      if (width(word, f, n) > max) {
        for (const ch of word) {
          if (width(line + ch, f, n) > max) await flush();
          line += ch;
        }
      } else line += (line ? " " : "") + word;
    }
    await flush();
  }
  await next();
  await paragraph(trip.title, 42, 29, title, pine);
  const count = days(trip) + 1;
  const range = trip.date
    ? fmt(trip.date, true) +
      (count > 1 ? " - " + fmt(dateAt(trip.date, count - 1), true) : "")
    : "Dates open";
  await paragraph(
    range +
      "   ·   " +
      count +
      (count === 1 ? " day" : " days") +
      "   ·   " +
      trip.stops.length +
      (trip.stops.length === 1 ? " stop" : " stops") +
      "   ·   " +
      Math.round(
        lines.reduce((n, l) => n + lengthKm(l.path), 0),
      ).toLocaleString() +
      " km",
    42,
    12,
    body,
    muted,
  );
  if (trip.stops.length) {
    const map = await render([trip], lines, [], false, true);
    const img = await pdf.embedPng(await map.arrayBuffer());
    const height = (511 * img.height) / img.width;
    await space(height + 76);
    y += 15;
    page!.drawImage(img, { x: 42, y: 842 - y - height, width: 511, height });
    y += height + 7;
    await paragraph(
      "Route distances are approximate. Check departure times with the operator.",
      42,
      10,
      body,
      muted,
    );
  }
  y += 12;
  let last = -1;
  for (const [i, s] of trip.stops.entries()) {
    const start = days(trip, i),
      journey = s.journey;
    async function dayHeading(d: number) {
      if (last === d) return;
      await space(77);
      y += 6;
      rule(y);
      y += 8;
      await paragraph(
        "DAY " +
          (d + 1) +
          (trip.date
            ? "   /   " + fmt(dateAt(trip.date, d), true).toUpperCase()
            : ""),
        42,
        11,
        bold,
        rust,
      );
      last = d;
    }
    await space(78);
    await dayHeading(start);
    if (i > 0) {
      const line = lines[i - 1];
      const label = journey?.minutes
        ? duration(journey.minutes)
        : Math.round(lengthKm(line.path)) + " km";
      await paragraph(
        [
          s.mode,
          trip.stops[i - 1].name + " to " + s.name,
          journey?.summary,
          label,
        ]
          .filter(Boolean)
          .join(" · "),
        42,
        12,
        bold,
        colors[s.mode],
      );
      for (const details of journey?.lines || [])
        await paragraph(details, 58, 11, body, muted);
    }
    await space(39);
    await paragraph(
      s.name + (s.country ? " · " + s.country : ""),
      42,
      16,
      title,
      pine,
    );
    await paragraph(
      s.nights
        ? s.nights + (s.nights === 1 ? " night" : " nights")
        : "Day stop",
      42,
      11,
      body,
      muted,
    );
    const activities = s.items
      .slice()
      .sort(
        (a, b) =>
          a.day - b.day || (a.time || "99").localeCompare(b.time || "99"),
      );
    async function activity(label: string, item: Item, saved = false) {
      const note = item.publicNote,
        links = activityLinks(item);
      if (note || links.length) await space(34);
      await paragraph(label, 58, saved ? 11 : 12, body, saved ? muted : ink);
      if (note) {
        for (const line of note.split(/\r?\n/)) {
          await paragraph(line, 74, 11, body, muted);
        }
      }
      for (const link of links)
        await paragraph(link.href, 74, 10, body, pine, link);
      if (note || links.length) y += 4;
    }
    for (const act of activities.filter(
      (a) => a.day >= 0 && a.day <= s.nights,
    )) {
      if (last !== start + act.day) {
        await dayHeading(start + act.day);
        await paragraph(s.name, 42, 13, bold, pine);
      }
      await activity((act.time || "Any time") + "   ·   " + act.name, act);
    }
    for (const act of activities.filter((a) => a.day < 0 || a.day > s.nights))
      await activity("Saved idea   ·   " + act.name, act, true);
    y += 9;
  }
  const pages = pdf.getPages();
  for (const [i, p] of pages.entries()) {
    page = p;
    await text(i + 1 + " / " + pages.length, 505, 818, 10, bold, pine);
  }
  const file = await pdf.save();
  const a = document.createElement("a"),
    uri = URL.createObjectURL(
      new Blob([new Uint8Array(file)], { type: "application/pdf" }),
    );
  a.download =
    (trip.title.replace(/[<>:"/\\|?*]/g, "").trim() || "Atlas") +
    " - Itinerary.pdf";
  a.href = uri;
  a.click();
  setTimeout(() => URL.revokeObjectURL(uri), 30000);
}
