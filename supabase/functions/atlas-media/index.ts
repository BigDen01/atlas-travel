import { createClient } from "npm:@supabase/supabase-js@2.57.4";
const url = Deno.env.get("SUPABASE_URL")!,
  anon = Deno.env.get("SUPABASE_ANON_KEY")!;
const opts = { persistSession: false, autoRefreshToken: false };
const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: opts,
});
const bucket = "atlas-albums";
const files = admin.storage.from(bucket);
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "OPTIONS, POST",
  "Cache-Control": "no-store",
};
const reply = (status: number, value: unknown) =>
  Response.json(value, { headers, status });
const failure = (message: string) => reply(400, { message });
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
async function clean() {
  const { data: paths } = await admin.rpc("atlas_cleanup", { removed: [] });
  if (paths?.length) {
    const { error } = await files.remove(paths);
    if (!error) await admin.rpc("atlas_cleanup", { removed: paths });
  }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (
    req.method !== "POST" ||
    Number(req.headers.get("content-length")) > 2100000
  )
    return failure("Invalid album request");
  try {
    const { trip_id, access_id, image, ids, cleanup } = await req.json();
    const auth = req.headers.get("authorization") || "";
    const session = /^Bearer eyJ/.test(auth) ? auth : "Bearer " + anon;
    const client = createClient(url, anon, {
      auth: opts,
      global: { headers: { Authorization: session } },
    });
    if (cleanup) {
      if (!(await client.auth.getUser(session.slice(7))).data.user)
        return failure("Sign in first");
      await clean();
      return reply(200, { ok: true });
    }
    if (
      typeof trip_id !== "string" ||
      !uuid.test(trip_id) ||
      (access_id !== null &&
        (typeof access_id !== "string" || !uuid.test(access_id)))
    )
      return failure("Invalid trip");
    const args = { trip_id, access_id };
    const writing = typeof image === "string";
    // Permissions come from the caller's scoped RPC. Only Storage uses admin credentials.
    const { data: photos, error } = await client.rpc("atlas_gallery", {
      ...args,
      writing,
    });
    if (error || !photos)
      return failure(
        error?.message?.includes("limit")
          ? "Album full. Save to a synced folder instead."
          : "Album access denied",
      );
    if (!writing) {
      if (
        !Array.isArray(ids) ||
        ids.length < 1 ||
        ids.length > 6 ||
        ids.some(
          (id) =>
            !photos.some(
              (p: { id: string; external: boolean }) =>
                p.external && p.id === id,
            ),
        )
      )
        return failure("Photo unavailable");
      const links = await files.createSignedUrls(
        ids.map((id) => trip_id + "/" + id + ".jpg"),
        90,
      );
      if (links.error || links.data.some((x) => !x.signedUrl))
        return failure("Could not open the album");
      return reply(
        200,
        links.data.map((x) => x.signedUrl),
      );
    }
    if (image.length > 2000000) return failure("Use a smaller image");
    const bytes = Uint8Array.from(atob(image), (s) => s.charCodeAt(0));
    if (
      bytes[0] !== 255 ||
      bytes[1] !== 216 ||
      bytes[2] !== 255 ||
      bytes.at(-2) !== 255 ||
      bytes.at(-1) !== 217
    )
      return failure("Use a JPEG photo");
    const info = await admin.storage.getBucket(bucket);
    if (!info.data) {
      const created = await admin.storage.createBucket(bucket, {
        public: false,
        fileSizeLimit: 1500000,
        allowedMimeTypes: ["image/jpeg"],
      });
      if (created.error)
        return failure("Could not prepare private storage. Please retry.");
    } else if (info.data.public)
      return failure("Album storage must be private");
    const photo_id = crypto.randomUUID(),
      path = trip_id + "/" + photo_id + ".jpg";
    const stored = await files.upload(path, bytes, {
      contentType: "image/jpeg",
      upsert: false,
    });
    if (stored.error)
      return failure("Upload unavailable. Try saving to a synced folder.");
    const attached = await client.rpc("atlas_attach", { ...args, photo_id });
    if (attached.error) {
      await files.remove([path]);
      return failure(
        "Could not save the photo. Check trip access and available space.",
      );
    }
    await clean().catch(() => {});
    return reply(200, { id: photo_id });
  } catch {
    return failure("Could not complete the album request.");
  }
});
