import { useEffect, useRef, useState } from "react";
import { Pencil, Users } from "lucide-react";
import { cloud, role } from "./cloud";
import { uid, type Trip } from "./model";
import { mergeTrip } from "./merge";
import { Dialog } from "./Forms";
import "./collaboration.css";

type Person = { id: string; name: string; role: string; editing: string };
const labels: Record<string, string> = {
  owner: "Owner",
  edit: "Editor",
  view: "Viewer",
};
const palette = ["#226657", "#9b492b", "#64539d", "#2c6094", "#975173"];
const color = (id: string) =>
  palette[parseInt(id.slice(0, 2), 16) % palette.length];
const session = uid();
const fallback = labels[role] + " " + session.slice(0, 3).toUpperCase();
const clean = (s: string) =>
  s
    .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "")
    .trim()
    .slice(0, 24);

export function useRoom(
  room: string | undefined,
  tripId: string | undefined,
  editing: string,
  sync: () => void,
) {
  const [people, list] = useState<Person[]>([]),
    [connected, ready] = useState(false);
  const [names, rename] = useState<Record<string, string>>({});
  const name = (tripId && names[tripId]) || fallback;
  const latest = useRef(sync);
  latest.current = sync;
  const channel = useRef<ReturnType<
    NonNullable<typeof cloud>["channel"]
  > | null>(null);
  useEffect(() => {
    const client = cloud;
    ready(false);
    list([]);
    if (!client || !room) return;
    let active = true;
    let timer: number | undefined;
    const refresh = () => {
      if (!active || timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        if (active) latest.current();
      }, 65);
    };
    const c = client.channel("atlas:" + room, {
      config: { presence: { key: session } },
    });
    channel.current = c;
    // Presence is advisory. A message can only prompt an authorized read.
    c.on("broadcast", { event: "refresh" }, refresh)
      .on("presence", { event: "sync" }, () => {
        if (!active) return;
        const others: Person[] = [];
        for (const [id, records] of Object.entries(c.presenceState<Person>())) {
          const p = records.at(-1);
          if (
            !p ||
            id === session ||
            !/^[a-f0-9-]{36}$/.test(id) ||
            typeof p.role !== "string" ||
            !Object.hasOwn(labels, p.role) ||
            typeof p.name !== "string"
          )
            continue;
          others.push({
            id,
            name: clean(p.name) || labels[p.role],
            role: p.role,
            editing:
              p.role !== "view" && typeof p.editing === "string"
                ? p.editing.slice(0, 50)
                : "",
          });
        }
        list(others.sort((a, b) => a.id.localeCompare(b.id)));
      })
      .subscribe((status) => {
        if (!active) return;
        ready(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") refresh();
        else list([]);
      });
    return () => {
      active = false;
      clearTimeout(timer);
      channel.current = null;
      void client.removeChannel(c);
    };
  }, [room]);
  useEffect(() => {
    if (connected && room)
      void channel.current?.track({
        name,
        role,
        editing: /^(add|title|[a-f0-9-]{36})$/.test(editing) ? editing : "",
      });
  }, [connected, name, editing, room]);
  return {
    people,
    connected,
    name,
    change: (v: string) =>
      tripId && rename((prev) => ({ ...prev, [tripId]: clean(v) })),
  };
}

type Live = ReturnType<typeof useRoom>;
export function Editing({
  people,
  target,
}: {
  people: Person[];
  target?: string;
}) {
  const names = people
    .filter((p) => p.editing && p.editing === target)
    .map((p) => p.name);
  if (!names.length) return null;
  return (
    <span className="editing">
      <Pencil size={12} />
      {names.join(", ")} {names.length === 1 ? "is" : "are"} editing
    </span>
  );
}

export function Participants({
  live,
  trip,
  online,
  status,
}: {
  live: Live;
  trip: Trip;
  online: boolean;
  status: string;
}) {
  const [open, show] = useState(false);
  const { people, name } = live;
  const connected = online && live.connected;
  const count = connected ? people.length + 1 : 0;
  const synced = status === "Shared trip" || status === "Synced";
  const text = !online
    ? "Offline"
    : !synced
      ? status
      : connected
        ? "Live"
        : "Reconnecting";
  const activity = (p: Person) =>
    p.editing === "title"
      ? "Editing trip details"
      : p.editing === "add"
        ? "Adding a stop"
        : p.editing && trip.stops.some((s) => s.id === p.editing)
          ? "Editing " + trip.stops.find((s) => s.id === p.editing)!.name
          : "Viewing";
  return (
    <>
      <button
        className="liveButton"
        aria-label={text + " · " + count + " online · Trip collaborators"}
        onClick={() => show(true)}
        title={text + " · " + people.map((p) => p.name).join(", ")}
      >
        <i className={connected && synced ? "on" : ""} />
        <span>{text}</span>
        <Users size={15} />
        {connected ? count : ""}
        <span className="faces">
          {connected &&
            people.slice(0, 3).map((p) => (
              <b key={p.id} style={{ background: color(p.id) }}>
                {p.name[0].toUpperCase()}
              </b>
            ))}
        </span>
      </button>
      {open && (
        <Dialog title="Trip collaborators" close={() => show(false)}>
          <p role="status">
            {connected
              ? "Changes appear here when you save."
              : online
                ? "Reconnecting to live updates. Atlas will also check periodically."
                : "Offline. Keep this tab open to sync when you reconnect."}
          </p>
          <div className="crew">
            {[{ id: session, name, role, editing: "" }, ...people].map((p) => (
              <div key={p.id}>
                <b style={{ background: color(p.id) }}>
                  {p.name[0].toUpperCase()}
                </b>
                <div>
                  <strong>
                    {p.name}
                    {p.id === session ? " (you)" : ""}
                  </strong>
                  <small>
                    {labels[p.role]}
                    {p.id !== session ? " · " + activity(p) : ""}
                  </small>
                </div>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              live.change(String(new FormData(e.currentTarget).get("alias")));
              show(false);
            }}
          >
            <label>
              Display name
              <input
                name="alias"
                maxLength={24}
                defaultValue={name === fallback ? "" : name}
                placeholder={fallback}
              />
            </label>
            <small>
              Visible to everyone here for this session. Names are self-chosen.
            </small>
            <button className="primary">Save display name</button>
          </form>
        </Dialog>
      )}
    </>
  );
}

export function ReviewEdits({
  review,
  resolve,
  backup,
}: {
  review: { base?: Trip; local: Trip; shared: Trip };
  resolve: (choices: boolean[]) => void;
  backup: () => void;
}) {
  const { base, local, shared } = review;
  const [choices, pick] = useState<Record<number, boolean>>({});
  const fields = base
    ? mergeTrip(base, local, shared).differences
    : [{ label: "Whole trip", local: local.title, shared: shared.title }];
  return (
    <Dialog title="Review overlapping edits">
      <p>
        {base
          ? "Choose a version for each change. Atlas will keep your other edits and theirs."
          : "This device saved changes with an older version of Atlas. Back up your copy before choosing a trip."}
      </p>
      {fields.map((f, i) => (
        <fieldset key={i} className="overlap">
          <legend>{f.label}</legend>
          {[true, false].map((mine) => (
            <button
              key={String(mine)}
              aria-pressed={choices[i] === mine}
              onClick={() => pick({ ...choices, [i]: mine })}
            >
              <strong>{mine ? "Mine" : "Shared"}</strong>
              <span>{mine ? f.local : f.shared}</span>
            </button>
          ))}
        </fieldset>
      ))}
      <button
        className="primary"
        disabled={fields.some((_, i) => choices[i] === undefined)}
        onClick={() => resolve(fields.map((_, i) => choices[i]))}
      >
        Apply choices
      </button>
      <button className="text" onClick={backup}>
        Back up my copy
      </button>
    </Dialog>
  );
}
