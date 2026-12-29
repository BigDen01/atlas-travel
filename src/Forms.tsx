import { modeStyle } from "./theme";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  X,
  Search,
  MapPin,
  ArrowRight,
  Plane,
  TrainFront,
  Car,
  Footprints,
  Bike,
  BusFront,
  TramFront,
  Ship,
  TrainFrontTunnel,
  ExternalLink,
  Check,
  Clock3,
  ArrowUpRight,
  CalendarDays,
  Globe2,
  ChevronRight,
  Plus,
} from "lucide-react";
import {
  activityUrl,
  modes,
  uid,
  fmt,
  dateAt,
  days,
  toStop,
  newTrip,
  duration,
  clock,
  isoDate,
  type Trip,
  type Place,
  type Stop,
  type Mode,
  type Journey,
  type Item,
  type Entry,
} from "./model";
import {
  nearby,
  arc,
  type Airport,
  localSearch,
  findPlaces,
  bookingSite,
  routes,
  shrink,
  transit,
  ticketLink,
} from "./services";
export const icons = {
  Train: TrainFront,
  Flight: Plane,
  Bus: BusFront,
  Car,
  Walk: Footprints,
  Bicycle: Bike,
  Metro: TrainFrontTunnel,
  Tram: TramFront,
  Ferry: Ship,
};
export function Travel({ mode }: { mode: Mode }) {
  const Icon = icons[mode] || TrainFront;
  return <Icon size={17} />;
}
export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close?: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const el = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = el.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={el}
      className={wide ? "wide" : ""}
      aria-label={title}
      onCancel={(e) => {
        if (!close) e.preventDefault();
        else close();
      }}
      onClick={(e) => {
        if (e.target === el.current) close?.();
      }}
    >
      <section>
        <div className="dialogHead">
          <h2>{title}</h2>
          {close && (
            <button
              type="button"
              className="icon"
              aria-label="Close"
              onClick={close}
            >
              <X />
            </button>
          )}
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function SearchBox({
  pick,
  hint = "Search cities or stations",
  auto = false,
}: {
  pick: (p: Place) => void;
  hint?: string;
  auto?: boolean;
}) {
  const [q, Q] = useState(""),
    [places, list] = useState<Place[]>([]),
    [message, say] = useState(""),
    [open, show] = useState(auto),
    [busy, wait] = useState(false);
  const el = useRef<HTMLDivElement>(null),
    seq = useRef(0);
  useEffect(() => {
    const out = (e: Event) => {
      if (!el.current?.contains(e.target as Node)) show(false);
    };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, []);
  useEffect(() => {
    const n = ++seq.current;
    say("");
    wait(false);
    localSearch(q)
      .then((v) => {
        if (n === seq.current) list(v);
      })
      .catch(() => list([]));
  }, [q]);
  async function online() {
    if (!q.trim()) return;
    show(true);
    wait(true);
    const n = ++seq.current;
    try {
      const v = await findPlaces(q);
      if (seq.current === n) {
        if (v.length) list(v);
        say(
          v.length
            ? "Results from Transitous"
            : "No matches. Try the city name or drop a pin on the map.",
        );
      }
    } catch {
      if (n === seq.current)
        say("Online search unavailable. Try the local list or drop a map pin.");
    } finally {
      if (n === seq.current) wait(false);
    }
  }
  return (
    <div ref={el} className="searchbox">
      <div className="field">
        <Search size={18} />
        <input
          aria-label={hint}
          autoFocus={auto}
          placeholder={hint}
          value={q}
          onFocus={() => show(true)}
          onChange={(e) => {
            Q(e.target.value);
            show(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void online();
            }
            if (e.key === "Escape") show(false);
          }}
        />
        {q && (
          <button type="button" aria-label="Clear search" onClick={() => Q("")}>
            <X size={16} />
          </button>
        )}
      </div>
      {open && (
        <div className="result">
          {message && <small>{message}</small>}
          {places.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                show(false);
                Q("");
                pick(p);
              }}
            >
              <MapPin size={16} />
              <span>
                {p.name}
                <small>{p.country}</small>
              </span>
            </button>
          ))}
          {q.trim() && (
            <button
              type="button"
              disabled={busy}
              onClick={online}
              className="text"
            >
              <Globe2 size={16} />
              {busy ? "Searching…" : "Search more places online"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
function Stay({
  nights,
  change,
  day,
}: {
  nights: number;
  change: (n: number) => void;
  day: number;
}) {
  return (
    <div className="stay">
      <b>Day {day} · Stay at this stop</b>
      <div className="daytabs">
        {["Same day", "1 night", "2+ nights"].map((v, i) => (
          <button
            key={v}
            type="button"
            aria-pressed={Math.min(2, nights) === i}
            onClick={() => change(i)}
          >
            {v}
          </button>
        ))}
      </div>
      {nights >= 2 && (
        <label>
          Nights at this stop
          <input
            type="number"
            required
            min={2}
            max={365}
            defaultValue={nights}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (n >= 2 && n <= 365 && Number.isInteger(n)) change(n);
            }}
          />
        </label>
      )}
      <small>
        {nights === 0
          ? "Your next stop will also be on Day " + day + "."
          : "Your next stop will start on Day " + (day + nights) + "."}
      </small>
    </div>
  );
}
export function TripForm({
  old,
  done,
}: {
  old?: Trip;
  done: (t: Trip) => void;
}) {
  const [nights, setNights] = useState(0);
  const [name, N] = useState(old?.title || ""),
    [date, D] = useState(old?.date || ""),
    [p, P] = useState<Place>();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        done(
          old
            ? {
                ...old,
                title: name.trim(),
                date,
                stops:
                  date === old.date
                    ? old.stops
                    : old.stops.map((s) => ({ ...s, journey: undefined })),
              }
            : newTrip(name.trim(), date, p ? [toStop(p, "Train", nights)] : []),
        );
      }}
    >
      <label>
        Trip name
        <input
          autoFocus
          required
          maxLength={100}
          placeholder="A weekend in France"
          value={name}
          onChange={(e) => N(e.target.value)}
        />
      </label>
      <label>
        Start date <small>Optional</small>
        <input type="date" value={date} onChange={(e) => D(e.target.value)} />
      </label>
      {!old && (
        <div>
          <b>Starting point</b>
          {p ? (
            <button type="button" className="row" onClick={() => P(undefined)}>
              <MapPin />
              {p.name}
              <X />
            </button>
          ) : (
            <SearchBox pick={P} hint="Where are you leaving from?" />
          )}
        </div>
      )}
      {!old && p && <Stay day={1} nights={nights} change={setNights} />}
      {old && old.date !== date && old.stops.some((s) => s.journey) && (
        <p>
          Changing the start date clears selected departures. Your stops and
          notes stay in place.
        </p>
      )}
      <button className="primary" disabled={!name.trim()}>
        {old ? "Save changes" : "Create trip"}
        <ArrowRight />
      </button>
    </form>
  );
}
export function Transport({
  value,
  change,
}: {
  value: Mode;
  change: (m: Mode) => void;
}) {
  return (
    <div className="modegrid">
      {modes.map((m) => (
        <button
          type="button"
          key={m}
          style={modeStyle(m)}
          aria-pressed={value === m}
          onClick={() => change(m)}
        >
          <Travel mode={m} />
          {m}
        </button>
      ))}
    </div>
  );
}
export function StopForm({
  day,
  start,
  existing,
  place,
  save,
  privateFields,
}: {
  day: number;
  start: boolean;
  existing?: Stop;
  place?: Place;
  save: (s: Stop) => void;
  privateFields: boolean;
}) {
  const [s, S] = useState<Stop | undefined>(
    () => existing || (place ? toStop(place) : undefined),
  );
  if (!s)
    return (
      <div className="chooseplace">
        <SearchBox auto pick={(a) => S(toStop(a))} />
      </div>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (s.name.trim()) save(s);
      }}
    >
      <label>
        Place name
        <input
          required
          value={s.name}
          onChange={(e) => S({ ...s, name: e.target.value })}
        />
      </label>
      <div className="between">
        <small>
          <MapPin size={14} /> {s.country}
        </small>
        {!existing && (
          <button type="button" className="text" onClick={() => S(undefined)}>
            Change place
          </button>
        )}
      </div>
      <Stay
        day={day}
        nights={s.nights}
        change={(nights) => S({ ...s, nights })}
      />
      {!start && !existing && (
        <div>
          <b>How will you get there?</b>
          <Transport value={s.mode} change={(mode) => S({ ...s, mode })} />
        </div>
      )}
      {privateFields && (
        <>
          <label>
            Personal notes <small>Only you</small>
            <textarea
              rows={2}
              placeholder="Hotel, check-in details, reminders…"
              value={s.note}
              onChange={(e) => S({ ...s, note: e.target.value })}
            />
          </label>
          <label>
            Booking reference <small>Only you</small>
            <input
              value={s.booking}
              onChange={(e) => S({ ...s, booking: e.target.value })}
            />
          </label>
        </>
      )}
      <button className="primary" disabled={!s.name.trim()}>
        <Check />
        {existing ? "Save details" : start ? "Set starting point" : "Add stop"}
      </button>
    </form>
  );
}
export function LegForm({
  t,
  i,
  save,
  locked,
}: {
  t: Trip;
  i: number;
  save: (mode: Mode, j?: Journey) => void;
  locked: boolean;
}) {
  const a = t.stops[i - 1],
    b = t.stops[i],
    initial = dateAt(t.date, days(t, i));
  const [mode, M] = useState(b.mode),
    [date, D] = useState(initial || isoDate(new Date())),
    [time, T] = useState("09:00"),
    [busy, B] = useState(false),
    [msg, S] = useState(""),
    [found, F] = useState<Journey[]>([]),
    [manual, A] = useState(""),
    [end, E] = useState("");
  const [seller, url] = bookingSite(a, b, mode),
    j = b.journey,
    ride = transit(mode),
    air = mode === "Flight";
  const [airports, setAirports] = useState<Airport[]>();
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  useEffect(() => {
    if (air && !airports)
      fetch("./data/airports.json")
        .then((r) => r.json())
        .then(setAirports)
        .catch(() => setAirports([]));
  }, [air, airports]);
  const departures = air && airports ? nearby(airports, a) : [];
  const arrivals = air && airports ? nearby(airports, b) : [];
  const from = departures.find((x) => x.code === origin) || departures[0];
  const to =
    arrivals.find((x) => x.code === destination) ||
    arrivals.find((x) => x.code !== from?.code) ||
    arrivals[0];
  const flight =
    air && from && to && from.code !== to.code
      ? {
          mode,
          path: [a.xy, ...arc(from.xy, to.xy), b.xy],
          summary: from.code + " → " + to.code,
          lines: [
            fmt(date, true),
            from.name + " → " + to.name,
            "Illustrative airport route",
          ].filter(Boolean),
          minutes: 0,
          start: "",
          end: "",
          stops: [],
          link: ticketLink(
            { ...a, name: from.code },
            { ...b, name: to.code },
            mode,
            date,
          ),
        }
      : null;
  async function load() {
    B(true);
    S("");
    F([]);
    try {
      const r = await routes(a, b, mode, date, time);
      F(r);
      if (!r.length)
        S(
          "No matching service found. Try another time, enter details, or check the operator.",
        );
    } catch (e) {
      S((e as Error).message);
    } finally {
      B(false);
    }
  }
  const safeLink =
    mode === j?.mode && j?.link && /^https:\/\//i.test(j.link) ? j.link : null;
  return (
    <div className="stack">
      <div className="legHeading">
        {a.name}
        <ArrowRight />
        {b.name}
      </div>
      {j && (
        <article className="ticket">
          {j.start && (
            <small>
              {new Date(j.start).toLocaleDateString("en-GB", {
                timeZone: a.tz,
                dateStyle: "medium",
              })}
            </small>
          )}
          <b>{j.summary}</b>
          {j.price && <small>{j.price}</small>}
          {j.lines.map((l, k) => (
            <small key={k}>{l}</small>
          ))}
          {j.stops.length > 0 && (
            <details>
              <summary>Intermediate stops</summary>
              {j.stops.join(" · ")}
            </details>
          )}
        </article>
      )}
      {!locked && (
        <>
          <fieldset disabled={busy}>
            <Transport
              value={mode}
              change={(m) => {
                M(m);
                F([]);
                S("");
              }}
            />
            <div className="two">
              <label>
                Departure date
                <input
                  type="date"
                  value={date}
                  onChange={(e) => {
                    D(e.target.value);
                    F([]);
                  }}
                />
              </label>
              <label>
                Time at origin
                <input
                  type="time"
                  value={time}
                  onChange={(e) => {
                    T(e.target.value);
                    F([]);
                  }}
                />
              </label>
            </div>
          </fieldset>
          {!a.tz && (
            <small>
              Times use the device time zone. Search online for a station with
              local time zone data.
            </small>
          )}
          {air &&
            (!airports ? (
              <small>Finding airports…</small>
            ) : from && to ? (
              <>
                <label>
                  Fly from
                  <select
                    value={from.code}
                    onChange={(e) => setOrigin(e.target.value)}
                  >
                    {departures.map((x) => (
                      <option value={x.code} key={x.code}>
                        {x.code} · {x.name} ({x.km} km)
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Fly to
                  <select
                    value={to.code}
                    onChange={(e) => setDestination(e.target.value)}
                  >
                    {arrivals.map((x) => (
                      <option value={x.code} key={x.code}>
                        {x.code} · {x.name} ({x.km} km)
                      </option>
                    ))}
                  </select>
                </label>
                {flight ? (
                  <>
                    <small>
                      Nearby airports from OurAirports. Check schedules and
                      fares before booking.
                    </small>
                    <a
                      className="outline"
                      href={flight.link}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Check {flight.summary} on Google Flights{" "}
                      <ExternalLink size={16} />
                    </a>
                    <button
                      className="primary"
                      onClick={() => save(mode, flight)}
                    >
                      <Plane /> Save airport route
                    </button>
                  </>
                ) : (
                  <small>Choose two different airports.</small>
                )}
              </>
            ) : (
              <small>
                No airport pair found within 200 km. Try a city search below.
              </small>
            ))}
          {!air && (
            <button
              className="primary"
              disabled={!date || !time || busy}
              onClick={load}
            >
              <Search />
              {busy
                ? "Finding routes…"
                : ride
                  ? "Search departures"
                  : "Calculate route"}
            </button>
          )}
          {msg && <p role="status">{msg}</p>}
          {found.map((r, k) => (
            <button className="ticket" key={k} onClick={() => save(mode, r)}>
              <b>
                {clock(r.start, a.tz)} – {clock(r.end, b.tz)} ·{" "}
                {duration(r.minutes)}
              </b>
              <strong>
                {r.summary} <ChevronRight />
              </strong>
              {r.lines.map((v, j) => (
                <small key={j}>{v}</small>
              ))}
              {r.price && <small>{r.price}</small>}
              <small>Transitous · Select this route</small>
            </button>
          ))}
          {(ride || air) && (
            <details>
              <summary>Enter ticket details manually</summary>
              <label>
                Service or flight number
                <input value={manual} onChange={(e) => A(e.target.value)} />
              </label>
              <label>
                Arrival time at destination
                <input
                  type="time"
                  value={end}
                  onChange={(e) => E(e.target.value)}
                />
              </label>
              <button
                className="outline"
                disabled={!manual || !date || !time || busy}
                onClick={() =>
                  save(mode, {
                    mode,
                    path: flight?.path || [],
                    link: flight?.link,
                    summary: manual,
                    lines: [
                      ...(flight ? [flight.summary] : []),
                      fmt(date, true) +
                        " · " +
                        time +
                        " → " +
                        (end || "Arrival open"),
                    ],
                    minutes: 0,
                    start: "",
                    end: "",
                    stops: [],
                  })
                }
              >
                Save ticket details
              </button>
            </details>
          )}
          <button
            className="outline"
            disabled={busy}
            onClick={() => save(mode)}
          >
            {j ? "Replace departure with " : "Use "}
            {mode.toLowerCase()} estimate
          </button>
        </>
      )}
      {(ride || air) && (
        <section className="booking">
          <small>Check current prices with the seller</small>
          <a
            href={ticketLink(a, b, mode, date)}
            target="_blank"
            rel="noreferrer"
          >
            Search {air ? "flights" : "tickets"} <ExternalLink />
          </a>
          <a href={safeLink || url} target="_blank" rel="noreferrer">
            {safeLink
              ? air
                ? "Saved flight search"
                : "Visit operator"
              : seller}
            <ArrowUpRight />
          </a>
        </section>
      )}
    </div>
  );
}
export function ActivityForm({
  offset,
  stop,
  old,
  place,
  day,
  save,
}: {
  offset: number;
  stop: Stop;
  old?: Item;
  place?: Place;
  day: number;
  save: (x: Item) => void;
}) {
  const [x, setItem] = useState<Item>(
    () =>
      old || {
        id: uid(),
        day,
        time: "",
        name: place?.name || "",
        xy: place?.xy,
      },
  );
  const [links, setLinks] = useState(
    old?.publicLinks?.length ? old.publicLinks : [""],
  );
  const [invalid, setInvalid] = useState<number>();
  const linkFields = useRef<HTMLDivElement>(null);
  function updateLinks(next: string[]) {
    setInvalid(undefined);
    setLinks(next);
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const urls = new Set<string>();
        for (const [i, value] of links.entries()) {
          if (!value.trim()) continue;
          const url = activityUrl(value);
          if (!url) {
            setInvalid(i);
            linkFields.current?.querySelectorAll("input")[i]?.focus();
            return;
          }
          urls.add(url.href);
        }
        save({
          ...x,
          publicNote: x.publicNote?.trim() || undefined,
          publicLinks: urls.size ? [...urls] : undefined,
        });
      }}
    >
      <label>
        Activity
        <input
          required
          autoFocus
          value={x.name}
          placeholder="Museum, café, train…"
          onChange={(e) => setItem({ ...x, name: e.target.value })}
        />
      </label>
      <div className="two">
        <label>
          Plan for
          <select
            value={x.day}
            onChange={(e) => setItem({ ...x, day: +e.target.value })}
          >
            <option value="-1">Saved for later</option>
            {Array.from({ length: stop.nights + 1 }, (_, i) => (
              <option key={i} value={i}>
                Day {offset + i + 1} · {stop.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Time (optional)
          <input
            type="time"
            value={x.time}
            onChange={(e) => setItem({ ...x, time: e.target.value })}
          />
        </label>
      </div>
      <label>
        Public notes <small>Optional</small>
        <textarea
          rows={3}
          value={x.publicNote ?? ""}
          placeholder="Meeting point, what to bring, ticket instructions…"
          aria-describedby="activityNoteHint"
          onChange={(e) => setItem({ ...x, publicNote: e.target.value })}
        />
      </label>
      <div className="activityLinksForm" ref={linkFields}>
        <label htmlFor="activityLink0">
          Public links <small>Optional</small>
        </label>
        {links.map((value, i) => (
          <div className="activityLinkRow" key={i}>
            <input
              id={"activityLink" + i}
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Website or booking link"
              aria-label={"Website or booking link " + (i + 1)}
              aria-describedby={
                invalid === i
                  ? "linkError activityNoteHint"
                  : "activityNoteHint"
              }
              aria-invalid={invalid === i}
              value={value}
              onChange={(e) =>
                updateLinks(
                  links.map((link, j) => (j === i ? e.target.value : link)),
                )
              }
            />
            {(links.length > 1 || value) && (
              <button
                type="button"
                className="icon danger"
                aria-label={"Remove link " + (i + 1)}
                onClick={() =>
                  updateLinks(
                    links.length === 1 ? [""] : links.filter((_, j) => j !== i),
                  )
                }
              >
                <X />
              </button>
            )}
          </div>
        ))}
        {invalid !== undefined && (
          <small role="alert" id="linkError">
            Enter a web address like https://example.com/tickets for link{" "}
            {invalid + 1}.
          </small>
        )}
        <button
          className="addActivityLink"
          type="button"
          onClick={() => {
            updateLinks([...links, ""]);
            requestAnimationFrame(() =>
              linkFields.current
                ?.querySelectorAll("input")
                [links.length]?.focus(),
            );
          }}
        >
          <Plus /> Add another link
        </button>
      </div>
      <small id="activityNoteHint">
        Anyone with the itinerary can see these notes and links, including in
        PDFs and printouts. Avoid links that give access to your reservation.
      </small>
      <button className="primary" disabled={!x.name.trim()}>
        <Check />
        Save activity
      </button>
    </form>
  );
}
export function JournalForm({
  t,
  selected,
  old,
  save,
}: {
  t: Trip;
  selected: number;
  old?: Entry;
  save: (e: Entry) => void;
}) {
  const [entry, A] = useState<Entry>(
    () =>
      old || {
        id: uid(),
        date: isoDate(new Date()),
        stop: t.stops[selected]?.name || "",
        text: "",
        photos: [],
      },
  );
  const [busy, B] = useState(false),
    [error, E] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(entry);
      }}
    >
      <div className="two">
        <label>
          Place
          <select
            value={entry.stop}
            onChange={(e) => A({ ...entry, stop: e.target.value })}
          >
            <option value="">Entire trip</option>
            {t.stops.map((s) => (
              <option key={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input
            type="date"
            value={entry.date}
            onChange={(e) => A({ ...entry, date: e.target.value })}
          />
        </label>
      </div>
      <label>
        Journal entry <small>Private</small>
        <textarea
          rows={5}
          autoFocus
          value={entry.text}
          placeholder="What do you want to remember?"
          onChange={(e) => A({ ...entry, text: e.target.value })}
        />
      </label>
      <label>
        Photos
        <input
          type="file"
          accept="image/*"
          multiple
          disabled={busy}
          onChange={async (e) => {
            B(true);
            E("");
            try {
              for (const f of Array.from(e.target.files || [])) {
                const src = await shrink(f);
                A((v) => ({
                  ...v,
                  photos: [...v.photos, { src, id: uid(), shared: false }],
                }));
              }
            } catch {
              E("Could not read a photo. Try a JPEG or PNG.");
            } finally {
              B(false);
            }
          }}
        />
      </label>
      {entry.photos.map((p) => (
        <div className="photoRow" key={p.id}>
          <img src={p.src} alt="Entry" />
          <label>
            <input
              type="checkbox"
              checked={p.shared}
              onChange={() =>
                A({
                  ...entry,
                  photos: entry.photos.map((photo) =>
                    photo === p ? { ...p, shared: !p.shared } : photo,
                  ),
                })
              }
            />
            Include in live link
          </label>
          <button
            type="button"
            className="icon"
            aria-label="Remove photo"
            onClick={() =>
              A({ ...entry, photos: entry.photos.filter((x) => x !== p) })
            }
          >
            <X />
          </button>
        </div>
      ))}
      {error && <p>{error}</p>}
      <button
        className="primary"
        disabled={busy || (!entry.text.trim() && !entry.photos.length)}
      >
        {busy ? "Preparing photos…" : "Save entry"}
      </button>
    </form>
  );
}
