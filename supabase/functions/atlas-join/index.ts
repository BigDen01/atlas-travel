// Public entry point. The invite secret and matching email are mandatory.
// The server validates again and consumes the ticket atomically in auth.users.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "apikey, authorization, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const result = (status: number, message: string) =>
  Response.json({ message }, { status, headers: cors });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (
    req.method !== "POST" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return result(400, "Use the Atlas invitation page.");
  try {
    const { code, email, password } = await req.json();
    if (
      typeof code !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(code) ||
      typeof email !== "string" ||
      email.length > 254 ||
      typeof password !== "string" ||
      password.length < 12 ||
      new TextEncoder().encode(password).length > 72
    )
      return result(
        400,
        "Use the invitation link, your invited email and a password of 12 to 72 bytes.",
      );
    const address = email.toLowerCase().trim();
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const post = (path: string, body: unknown) =>
      fetch(url + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: key,
          Authorization: "Bearer " + key,
        },
        body: JSON.stringify(body),
      });
    const check = await post("/rest/v1/rpc/atlas_ticket", { code, address });
    if (!check.ok)
      return result(503, "Registration is temporarily unavailable.");
    const ticket = await check.json();
    if (!ticket)
      return result(
        403,
        "Check the invited email. This invitation may have expired or already been used.",
      );
    const user = await post("/auth/v1/admin/users", {
      email: address,
      password,
      email_confirm: true,
      app_metadata: { atlas_ticket: ticket },
    });
    if (!user.ok)
      return result(
        409,
        "Could not create your account. Try a different password or ask for a new invitation.",
      );
    return result(200, "Account created");
  } catch {
    return result(400, "Unable to process this invitation.");
  }
});
