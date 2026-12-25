import { useState, useEffect, useRef } from "react";
import {
  FolderOpen,
  CloudUpload,
  ImagePlus,
  Share2,
  Download,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { zipSync } from "fflate";
import { role, rpc, token, albumFiles } from "./cloud";
import { type Trip, uid } from "./model";
import { shrink } from "./services";

const prefix = "data:image/jpeg;base64,";
const asFile = (src: string) =>
  new File(
    [Uint8Array.from(atob(src.slice(prefix.length)), (v) => v.charCodeAt(0))],
    "Atlas-" + uid() + ".jpg",
    { type: "image/jpeg" },
  );
const picker = window as Window & {
  showDirectoryPicker?: (options: {
    mode: "readwrite";
  }) => Promise<FileSystemDirectoryHandle>;
};

export function Album({ trip, connected }: { trip: Trip; connected: boolean }) {
  const owner = role === "owner",
    write = owner || role === "edit";
  const [queue, setQueue] = useState<string[]>([]),
    [photos, setPhotos] = useState<{ id: string; src: string }[]>([]),
    [busy, setBusy] = useState(false),
    [msg, status] = useState(""),
    [page, move] = useState(0),
    [count, total] = useState(0),
    [rev, refresh] = useState(0);
  const args = { trip_id: trip.id, access_id: owner ? null : token };
  const files = () => queue.map(asFile);
  const cache = useRef(new Map<string, string>());
  useEffect(() => {
    if (!connected) return;
    let active = true;
    setPhotos([]);
    async function load() {
      const all: { id: string; external: boolean }[] = await rpc("gallery", {
        ...args,
        writing: false,
      });
      if (!active) return;
      total(all.length);
      const rows = all.slice(page * 6, page * 6 + 6);
      const missing = rows
        .filter((p) => p.external && !cache.current.has(p.id))
        .map((p) => p.id);
      const urls: string[] = missing.length
        ? await albumFiles({ ...args, ids: missing })
        : [];
      const items = await Promise.all(
        rows.map(async ({ id, external }) => {
          const saved = cache.current.get(id);
          if (saved) return { id, src: saved };
          let src: string;
          if (external) {
            const file = await fetch(urls[missing.indexOf(id)], {
              cache: "no-store",
            });
            if (!file.ok) throw Error("Photo unavailable");
            const blob = await file.blob();
            src = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
          } else src = prefix + (await rpc("image", { ...args, photo_id: id }));
          return { id, src };
        }),
      );
      if (active) {
        cache.current = new Map(items.map((p) => [p.id, p.src]));
        setPhotos(items);
      }
    }
    load().catch(() => {
      if (active)
        status("Album unavailable. Check your connection and trip access.");
    });
    return () => {
      active = false;
    };
  }, [trip.id, page, connected, rev]);
  async function perform(task: () => Promise<void>) {
    status("");
    setBusy(true);
    try {
      await task();
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        status((e as Error).message || "Could not save photos.");
    } finally {
      setBusy(false);
    }
  }
  async function folder() {
    const dir = await picker.showDirectoryPicker!({ mode: "readwrite" });
    for (const file of files()) {
      const handle = await dir.getFileHandle(file.name, { create: true });
      const stream = await handle.createWritable();
      await stream.write(file);
      await stream.close();
    }
    status(
      "Saved " +
        queue.length +
        " to " +
        dir.name +
        ". Check your sync app for upload progress.",
    );
  }
  async function upload() {
    for (const src of queue) {
      await albumFiles({ ...args, image: src.slice(prefix.length) });
      setQueue((prev) => prev.slice(1));
    }
    status("Photos added to the shared album.");
    move(0);
    refresh((v) => v + 1);
  }
  async function archive() {
    const items: Record<string, Uint8Array> = {};
    for (const f of files())
      items[f.name] = new Uint8Array(await f.arrayBuffer());
    const el = document.createElement("a");
    const uri = URL.createObjectURL(
      new Blob([new Uint8Array(zipSync(items, { level: 0 }))], {
        type: "application/zip",
      }),
    );
    el.href = uri;
    el.download = "Atlas-photos.zip";
    el.click();
    setTimeout(() => URL.revokeObjectURL(uri), 4000);
  }
  const saved = owner
    ? trip.entries
        .flatMap((e) => e.photos)
        .filter((p) => p.src.startsWith(prefix))
    : [];
  return (
    <div className="stack">
      {write && (
        <>
          <small>
            Select photos to make compressed JPEG copies. Only photos you upload
            to the album are visible to everyone with a live trip link.
          </small>
          <label className="outline albumPick">
            <ImagePlus /> Choose photos
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={busy}
              onChange={(e) => {
                const input = e.currentTarget,
                  chosen = Array.from(input.files || []);
                input.value = "";
                void perform(async () => {
                  if (chosen.length + queue.length > 20)
                    throw Error("Choose up to 20 photos at a time.");
                  for (const file of chosen) {
                    const src = await shrink(file);
                    setQueue((q) => [...q, src]);
                  }
                });
              }}
            />
          </label>
          {!!saved.length && (
            <details>
              <summary>Choose from your journal</summary>
              <div className="albumGrid">
                {saved.map((p) => (
                  <button
                    key={p.id}
                    disabled={
                      busy || queue.includes(p.src) || queue.length >= 20
                    }
                    onClick={() => setQueue([...queue, p.src])}
                  >
                    <img src={p.src} alt="Select journal photo" />
                  </button>
                ))}
              </div>
            </details>
          )}
          {!!queue.length && (
            <>
              <b>Selected · {queue.length}</b>
              <div className="albumGrid">
                {queue.map((src, i) => (
                  <button
                    key={i}
                    disabled={busy}
                    aria-label={"Remove selection " + (i + 1)}
                    onClick={() => setQueue(queue.filter((_, j) => j !== i))}
                  >
                    <img src={src} alt="" />
                    <span>×</span>
                  </button>
                ))}
              </div>
              {connected && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => perform(upload)}
                >
                  <CloudUpload />
                  Upload to shared album
                </button>
              )}
              {picker.showDirectoryPicker && (
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => perform(folder)}
                >
                  <FolderOpen />
                  Save to synced folder
                </button>
              )}
              <small>
                Choose a shared Google Drive or OneDrive folder on your
                computer, or download a ZIP to upload yourself. Folder
                permissions control access to those copies.
              </small>
              {navigator.canShare?.({ files: [asFile(queue[0])] }) && (
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() =>
                    perform(() => navigator.share({ files: files() }))
                  }
                >
                  <Share2 />
                  Share to app
                </button>
              )}
              <button
                className="outline"
                disabled={busy}
                onClick={() => perform(archive)}
              >
                <Download />
                Download ZIP
              </button>
            </>
          )}
        </>
      )}
      {busy && <small>Working on photos…</small>}
      {msg && <p role="status">{msg}</p>}
      {connected ? (
        <>
          <div className="between">
            <h3>Shared album · {count}</h3>
            <button
              className="icon"
              aria-label="Refresh album"
              onClick={() => refresh((v) => v + 1)}
            >
              <RefreshCw />
            </button>
          </div>
          {!count && <small>No photos shared yet.</small>}
          {photos.map((p) => (
            <div key={p.id}>
              <img
                className="sharedPhoto"
                src={p.src}
                alt="Shared trip photo"
              />
              <div className="between">
                <a href={p.src} download={"Atlas-" + p.id + ".jpg"}>
                  Download photo
                </a>
                {owner && (
                  <button
                    className="icon danger"
                    disabled={busy}
                    aria-label="Delete shared photo"
                    onClick={() => {
                      if (
                        window.confirm(
                          "Permanently remove this photo from the shared album?",
                        )
                      )
                        void perform(async () => {
                          await rpc("remove_photo", {
                            trip_id: trip.id,
                            photo_id: p.id,
                          });
                          void albumFiles({ cleanup: true }).catch(() => {});
                          move(0);
                          refresh((v) => v + 1);
                        });
                    }}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            </div>
          ))}
          {(count > 6 || page > 0) && (
            <div className="between">
              <button disabled={!page} onClick={() => move(page - 1)}>
                Previous
              </button>
              <button
                disabled={(page + 1) * 6 >= count}
                onClick={() => move(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        <small>
          {trip.sample
            ? "Create or edit a trip before sharing an album."
            : "Sign in under Settings on the published website and sync this trip to enable its shared album."}
        </small>
      )}
    </div>
  );
}
