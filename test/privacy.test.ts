import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
test("sharing, sync conflicts, GPS isolation and revocation", async () => {
  const db = new PGlite();
  try {
    const id = crypto.randomUUID();
    await db.exec(
      "create schema auth; create table auth.users(id uuid); insert into auth.users values('" +
        id +
        "'); create role anon; create role authenticated; create role service_role;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;",
    );
    await db.exec(readFileSync("supabase/setup.sql", "utf8"));
    await db.exec(`create schema realtime;
      create table realtime.notices(payload jsonb, event text, topic text, private boolean);
      create function realtime.send(jsonb,text,text,boolean) returns void language sql as
      $$insert into realtime.notices values ($1,$2,$3,$4)$$;`);
    await db.exec(readFileSync("supabase/collaboration.sql", "utf8"));
    const call = async (sql: string, params: unknown[] = []) =>
      (
        await db.query<{ v: any }>(
          "select public.atlas_" + sql + " as v",
          params,
        )
      ).rows[0].v;
    await db.exec("set role anon");
    await expect(call("list()")).rejects.toThrow();
    await db.exec(
      "reset role; set role authenticated;set test.uid='" + id + "'",
    );
    const plan = JSON.stringify({ id, stops: [], title: "Paris", photos: [] });
    expect(
      await call("save($1,0,$2,$3)", [id, plan, '{"note":"secret"}']),
    ).toBe(1);
    const view = await call("access($1,'viewer',true)", [id]),
      edit = await call("access($1,'editor',true)", [id]),
      gps = await call("access($1,'device',true)", [id]);
    await db.exec("reset role; set test.uid='';set role anon");
    expect(await call("read($1,true)", [view])).toBe(null);
    expect(JSON.stringify(await call("read($1,false)", [view]))).not.toContain(
      "secret",
    );
    await expect(call("edit($1,1,$2)", [view, plan])).rejects.toThrow();
    expect(await call("edit($1,1,$2)", [edit, plan])).toBe(2);
    await expect(call("edit($1,1,$2)", [edit, plan])).rejects.toThrow();
    await expect(call("point($1,now(),1,2)", [gps])).rejects.toThrow();
    const jpeg = "/9j/2Q==";
    await expect(call("upload($1,$2,$3)", [id, view, jpeg])).rejects.toThrow();
    await expect(
      call("upload($1,$2,$3)", [id, edit, "YWJj"]),
    ).rejects.toThrow();
    await expect(call("album($1,null)", [id])).rejects.toThrow();
    const photo = await call("upload($1,$2,$3)", [id, edit, jpeg]);
    expect(await call("album($1,$2)", [id, view])).toEqual([photo]);
    expect(await call("image($1,$2,$3)", [id, view, photo])).toBe(jpeg);
    await expect(
      call("album($1,$2)", [crypto.randomUUID(), view]),
    ).rejects.toThrow();
    await expect(call("remove_photo($1,$2)", [id, photo])).rejects.toThrow();
    await db.exec("reset role;set role service_role");
    await call("point($1,now(),1,2)", [gps]);
    await db.exec(
      "reset role;set role authenticated;set test.uid='" + id + "'",
    );
    expect((await call("track($1)", [id])).length).toBe(1);
    const { room } = await call("read($1,false)", [view]);
    expect(room).toBeTruthy();
    expect([id, view, edit, gps]).not.toContain(room);
    expect((await call("list()"))[0].room).toBe(room);
    await call("access($1,'viewer',false)", [id]);
    expect((await call("read($1,true)", [edit])).room).not.toBe(room);
    await db.exec("reset role");
    const messages = (await db.query("select * from realtime.notices")).rows;
    expect(messages.length).toBe(5);
    for (const m of messages)
      expect(m).toEqual({
        topic: "atlas:" + room,
        event: "refresh",
        payload: {},
        private: false,
      });
    await db.exec("set role authenticated");
    expect(await call("read($1,false)", [view])).toBe(null);
    await expect(call("image($1,$2,$3)", [id, view, photo])).rejects.toThrow();
    await call("remove_photo($1,$2)", [id, photo]);
    expect(await call("album($1,null)", [id])).toEqual([]);
  } finally {
    await db.close();
  }
}, 25000);
