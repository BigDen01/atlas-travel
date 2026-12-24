// Deploy with --no-verify-jwt. The per-trip, revocable device URL authorizes uploads only.
Deno.serve(async (req) => {
  try {
    const params = new URL(req.url).searchParams;
    const device = params.get("device");
    if (!device || !/^[-0-9a-f]{36}$/i.test(device))
      return new Response("Missing device", { status: 401 });
    if (
      req.method === "POST" &&
      req.headers
        .get("content-type")
        ?.includes("application/x-www-form-urlencoded")
    ) {
      for (const [k, v] of new URLSearchParams(await req.text()))
        if (k !== "device") params.set(k, v);
    }
    const body = req.headers.get("content-type")?.includes("json")
      ? await req.json()
      : {};
    const location = body.location || body;
    const pos = location.coords || location;
    const x = Number(pos.longitude ?? params.get("lon") ?? NaN),
      y = Number(pos.latitude ?? params.get("lat") ?? NaN);
    const ts = location.timestamp ?? params.get("timestamp") ?? Date.now();
    const stamp = new Date(
      isNaN(Number(ts)) ? ts : Number(ts) * (Number(ts) < 1e11 ? 1000 : 1),
    ).toISOString();
    if (!(Math.abs(x) <= 180 && Math.abs(y) <= 90))
      return new Response("Invalid fix", { status: 400 });
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const response = await fetch(
      Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/atlas_point",
      {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ device_id: device, stamp, x, y }),
      },
    );
    return new Response(response.ok ? "OK" : "Unavailable", {
      status: response.ok ? 200 : 503,
    });
  } catch {
    return new Response("Invalid request", { status: 400 });
  }
});
