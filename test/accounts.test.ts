import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
test("incremental sync, enrollment, tenant boundaries, named sharing and upgrades", async () => {
  const db = new PGlite();
  const id = () => crypto.randomUUID(),
    admin = id(),
    bob = id(),
    outsider = id(),
    trip = id(),
    other = id();
  const call = async (name: string, ...vs: unknown[]) =>
    (
      await db.query<{ v: any }>(
        "select public.atlas_" +
          name +
          "(" +
          vs.map((_, i) => "$" + (i + 1)).join(",") +
          ") as v",
        vs,
      )
    ).rows[0].v;
  const login = async (user: string, role = "authenticated") =>
    db.exec("reset role; set test.uid='" + user + "';set role " + role);
  const setup = async (f: string) =>
    db.exec(readFileSync("supabase/" + f + ".sql", "utf8"));
  const plan = JSON.stringify({
    id: trip,
    title: "Mine",
    stops: [],
    photos: [],
  });
  try {
    await db.exec(`create schema auth;create table auth.users(id uuid primary key,email text unique,raw_app_meta_data jsonb);insert into auth.users values('${admin}','admin@example.com','{}'); create role anon; create role authenticated; create role service_role;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create schema realtime;create function realtime.send(jsonb,text,text,boolean)returns void language sql as $$select$$;`);
    await setup("setup");
    await setup("collaboration");
    await login(admin);
    await call("save", trip, 0, plan, '{"note":"private"}');
    const view = await call("access", trip, "viewer", true),
      edit = await call("access", trip, "editor", true),
      gps = await call("access", trip, "device", true);
    await db.exec("reset role");
    await setup("accounts");
    const obj = id();
    await db.exec(`create schema storage;create table storage.objects(name text,bucket_id text,metadata jsonb);create table storage.buckets(id text,public boolean);
    insert into storage.buckets values('atlas-albums',false);
    insert into storage.objects values('${trip}/${obj}.jpg','atlas-albums','{"size":32000,"mimetype":"image/jpeg"}');`);
    await setup("media");
    await setup("visibility");
    await setup("enrollment");
    await login(admin);
    const delta = async (who: string, known = {}) =>
      call("delta", JSON.stringify(known), who);
    expect((await delta(admin)).rows[0].plan.title).toBe("Mine");
    expect((await delta(admin, { [trip]: 1 })).rows[0].plan).toBeUndefined();
    expect(
      (await delta(admin, { [trip]: 1 })).rows[0].private_data,
    ).toBeUndefined();
    expect((await call("invites")).members).toBe(1);
    const address = "bob@example.org";
    const code = await call("invite", address);
    await expect(call("ticket", code, address)).rejects.toThrow();
    await login("", "anon");
    await expect(call("invite", address)).rejects.toThrow();
    expect((await call("follow", view, false, null, 1)).plan).toBeUndefined();
    expect((await call("follow", edit, true, null, 0)).plan.title).toBe("Mine");
    expect(await call("follow", view, true, null, 0)).toBeNull();
    await login("", "service_role");
    await call("point", gps, "2026-11-02", 1, 2);
    expect(await call("ticket", code, "x@example.org")).toBeNull();
    const ticket = await call("ticket", code, address);
    expect(ticket).toBeTruthy();
    await db.exec("reset role");
    const enroll = (uid: string, email: string, tid: string) =>
      db.query("insert into auth.users values($1,$2,$3)", [
        uid,
        email,
        JSON.stringify({ atlas_ticket: tid }),
      ]);
    await expect(
      enroll(outsider, "wrong@example.org", ticket),
    ).rejects.toThrow();
    await db.query("insert into auth.users values($1,$2,'{}')", [bob, address]);
    await db.query("update auth.users set raw_app_meta_data=$1 where id=$2", [
      JSON.stringify({ atlas_ticket: ticket }),
      bob,
    ]);
    await db.query(
      "update auth.users set raw_app_meta_data=raw_app_meta_data where id=$1",
      [bob],
    );
    await expect(
      enroll(outsider, "wrong@example.org", ticket),
    ).rejects.toThrow();
    await db.query(
      "insert into auth.users values($1,'other@example.com','{}')",
      [outsider],
    );
    await login(outsider);
    await expect(delta(outsider)).rejects.toThrow();
    await login(bob);
    expect((await delta(bob)).rows).toEqual([]);
    await expect(delta(admin)).rejects.toThrow();
    for (const [name, ...args] of [
      ["list"],
      ["invites"],
      ["invite", "x@y.com"],
      ["delete", trip],
      ["track", trip],
      ["positions", trip, 0],
      ["album", trip, null],
      ["access", trip, "viewer", true],
      ["people", trip],
      ["remove_photo", trip, id()],
      ["save", trip, 1, plan, plan],
      ["commit", admin, other, 0, plan, plan],
      ["share", trip, address, "edit"],
    ] as [string, ...unknown[]][])
      await expect(call(name, ...args)).rejects.toThrow();
    await call(
      "commit",
      bob,
      other,
      0,
      JSON.stringify({ id: other, title: "B" }),
      "{}",
    );
    await login(admin);
    expect((await delta(admin)).rows.length).toBe(1);
    expect((await call("positions", trip, 0)).length).toBe(1);
    expect(await call("positions", trip, 1)).toEqual([]);
    await expect(call("album", other, null)).rejects.toThrow();
    await call("share", trip, address, "view");
    expect((await call("people", trip))[0].editing).toBe(false);
    await login(bob);
    const hidden = async (who: string) =>
      (await call("library", JSON.stringify({ [trip]: 1 }), who)).hidden;
    expect(await hidden(bob)).toEqual([]);
    await call("visibility", bob, trip, true);
    await call("visibility", bob, trip, true);
    expect(await hidden(bob)).toEqual([trip]);
    await expect(call("visibility", admin, trip, false)).rejects.toThrow();
    await login(admin);
    expect(await hidden(admin)).toEqual([]);
    await call("visibility", admin, trip, true);
    expect(await hidden(admin)).toEqual([trip]);
    expect((await delta(admin)).rows[0].rev).toBe(1);
    expect((await call("follow", view, false, null, 0)).plan.title).toBe(
      "Mine",
    );
    await call("visibility", admin, trip, false);
    expect(await hidden(admin)).toEqual([]);
    await login(bob);
    expect(await hidden(bob)).toEqual([trip]);
    expect((await delta(bob)).shared[0].title).toBe("Mine");
    expect(await call("follow", null, true, trip, 0)).toBeNull();
    expect(
      (await call("follow", null, false, trip, 0)).private_data,
    ).toBeUndefined();
    await expect(call("contribute", trip, 1, plan)).rejects.toThrow();
    await expect(call("upload", trip, null, "/9j/2Q==")).rejects.toThrow();
    await login(admin);
    await call("share", trip, address, "edit");
    await login(bob);
    expect(await call("contribute", trip, 1, plan)).toBe(2);
    await expect(call("attach", trip, null, id())).rejects.toThrow();
    await call("attach", trip, null, obj);
    expect((await call("gallery", trip, null, false))[0]).toEqual({
      id: obj,
      external: true,
    });
    await expect(call("cleanup", "{}")).rejects.toThrow();
    const photo = await call("upload", trip, null, "/9j/2Q==");
    await expect(call("remove_photo", trip, photo)).rejects.toThrow();
    await login(admin);
    await call("share", trip, address, "remove");
    expect((await call("invites")).storage).toBe(32000);
    await call("remove_photo", trip, obj);
    await login("", "service_role");
    expect(await call("cleanup", "{}")).toEqual([trip + "/" + obj + ".jpg"]);
    await login(admin);
    const c = await call("invite", "next@example.org");
    await call("cancel", (await call("invites")).pending[0].id);
    await login("", "service_role");
    expect(await call("ticket", c, "next@example.org")).toBeNull();
    expect(await call("ticket", code, address)).toBeNull();
    await login(bob);
    expect(await call("follow", null, true, trip, 0)).toBeNull();
    expect(await hidden(bob)).toEqual([]);
    await expect(call("image", trip, null, photo)).rejects.toThrow();
  } finally {
    await db.close();
  }
}, 45000);
