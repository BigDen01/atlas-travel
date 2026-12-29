import { readFile } from "node:fs/promises";
import { PDFDocument, PDFDict, PDFHexString, PDFName } from "pdf-lib";
import { afterEach, expect, test, vi } from "vitest";
import { example } from "../src/model";
import { itinerary } from "../src/itinerary";

vi.mock("../src/Wrap", () => ({
  render: async () =>
    new Blob([
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    ]),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("PDF link annotations keep complete URLs on every wrapped line and saved idea", async () => {
  vi.stubGlobal(
    "fetch",
    async (path: string) => new Response(await readFile(new URL(path))),
  );
  vi.stubGlobal("document", {
    createElement: () => ({ getContext: () => ({}), click() {} }),
  });
  const download = vi
    .spyOn(URL, "createObjectURL")
    .mockReturnValue("blob:example");
  const trip = example();
  trip.stops = trip.stops.slice(0, 1);
  const ticket =
    "https://example.org/tour(1)?time=10&group=" + "abc".repeat(52) + "#book";
  const site = "https://museum.example/";
  trip.stops[0].items[0].publicLinks = [ticket];
  trip.stops[0].items[2].publicLinks = [site];
  await itinerary(trip, []);
  const file = download.mock.calls[0][0] as Blob;
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  const urls = pdf.getPages().flatMap((page) =>
    (page.node.Annots()?.asArray() ?? []).map((ref) => {
      const annotation = pdf.context.lookup(ref, PDFDict);
      const action = annotation.lookup(PDFName.of("A"), PDFDict);
      return action.lookup(PDFName.of("URI"), PDFHexString).decodeText();
    }),
  );
  expect(urls.filter((url) => url === ticket).length).toBeGreaterThan(1);
  expect(urls).toContain(site);
});
