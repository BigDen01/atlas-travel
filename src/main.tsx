import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Moon,
  Sun,
  Monitor,
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  Globe2,
  GripVertical,
  House,
  Image as PhotoIcon,
  Link,
  Lock,
  Map as MapIcon,
  MapPin,
  Menu,
  MoreHorizontal,
  Navigation,
  NotebookPen,
  Pencil,
  Plus,
  Printer,
  Route,
  Settings,
  Share2,
  Trash2,
  Upload,
  UserRound,
  Users,
  X,
  Waypoints,
  Clock3,
  Heart,
  CheckCircle2,
  FolderOpen,
  Eye,
  EyeOff,
  Footprints,
  LocateFixed,
  Mountain,
} from "lucide-react";
import {
  type Trip,
  type Entry,
  type Stop,
  type Item,
  type Place,
  type Mode,
  activityLinks,
  days,
  fmt,
  dateAt,
  isoDate,
  parseGpx,
  uid,
  validTrip,
  duration,
  lengthKm,
  updateRoute,
  clock,
  example,
} from "./model";
import {
  cloud,
  role,
  base,
  snapshot,
  trackingUrl,
  invite,
  sharedId,
} from "./cloud";
import { Join, Invitations, ShareMembers } from "./Accounts";
import { owner, canEdit, useAtlas, type Profile } from "./useAtlas";
import {
  ActivityForm,
  TripForm,
  JournalForm,
  StopForm,
  LegForm,
  SearchBox,
  Travel,
  Dialog,
} from "./Forms";
import { useRoom, Participants, Editing, ReviewEdits } from "./Collaboration";
import { OwnerAccess } from "./OwnerAccess";
import { Album } from "./Album";
import { worldTrips } from "./visibility";
import { Wrap } from "./Wrap";
import { itinerary } from "./itinerary";
import AtlasMap, { useLines } from "./Map";
import "@fontsource/figtree/latin-400.css";
import "@fontsource/figtree/latin-500.css";
import "@fontsource/figtree/latin-600.css";
import "@fontsource/figtree/latin-700.css";
import "@fontsource/lora/latin-500.css";
import "@fontsource/lora/latin-600.css";
import "./style.css";
import "./theme.css";
import "./tripPicker.css";
import { useTheme, modeStyle } from "./theme";
type Page = "trip" | "journal" | "world";
type Modal =
  | "library"
  | "new"
  | "rename"
  | "settings"
  | "add"
  | "edit"
  | "leg"
  | "activity"
  | "entry"
  | "share"
  | "gps"
  | "info"
  | "confirm"
  | "photos"
  | "backup"
  | "spot"
  | "options";
const project = "https://github.com/BigDen01/atlas-travel";
const none: Stop[] = [];
const flag = (t: Trip) =>
  t.completed
    ? "Completed"
    : t.sample
      ? "Sample trip"
      : t.date
        ? "Planned"
        : "No dates";
const stayText = (s: Stop) =>
  s.nights ? s.nights + (s.nights === 1 ? " night" : " nights") : "Day stop";
function range(t: Trip) {
  return t.date
    ? fmt(t.date) + " – " + fmt(dateAt(t.date, days(t)), true)
    : "Add travel dates";
}
function download(t: Trip) {
  const uri = URL.createObjectURL(
    new Blob([JSON.stringify(t)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = uri;
  a.download = t.title.replace(/[^a-zA-Z0-9 _-]/g, "") + ".atlas.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(uri), 3000);
}
function Session() {
  useEffect(() => {
    const onHash = () => location.reload();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [user, setUser] = useState<Profile | null | undefined>(
    cloud && (owner || sharedId) ? undefined : null,
  );
  useEffect(() => {
    if (!cloud || (!owner && !sharedId)) return;
    const {
      data: { subscription },
    } = cloud.auth.onAuthStateChange((_, session) => {
      const u = session?.user;
      setUser(u ? { id: u.id, email: u.email || "" } : null);
    });
    return () => subscription.unsubscribe();
  }, []);
  if (user === undefined) return <main className="notice">Opening Atlas…</main>;
  if (invite) return <Join signedIn={!!user} />;
  if (sharedId && !user)
    return (
      <main className="joinPage">
        <section>
          <h1>Atlas</h1>
          <p>Sign in to open this shared trip.</p>
          <OwnerAccess account="" />
          <a href={base}>Open Atlas</a>
        </section>
      </main>
    );
  return <App key={user?.id || "local"} user={user} />;
}
function App({ user }: { user: Profile | null }) {
  const theme = useTheme();
  const lib = useAtlas(user),
    {
      trip: t,
      state,
      choose,
      put,
      flash,
      message,
      links,
      account,
      live,
      fixes,
    } = lib;
  const [page, pageTo] = useState<Page>("trip"),
    [modal, setModal] = useState<Modal>(),
    [detail, showDetail] = useState(false),
    [selected, I] = useState(""),
    [draft, startDraft] = useState<Trip>(),
    [leg, L] = useState(1),
    [day, D] = useState(0),
    [entry, J] = useState<Entry>(),
    [item, A] = useState<Item>(),
    [place, P] = useState<Place>(),
    [focus, F] = useState<Place>(),
    [pending, H] = useState(false),
    [alert, S] = useState(""),
    [confirmAction, U] = useState<{ label: string; action: () => void }>(),
    [url, URLset] = useState(""),
    [online, O] = useState(navigator.onLine),
    [ready, R] = useState(false),
    [install, installPrompt] = useState<any>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (modal !== "library") return;
    const dismiss = (e: Event) => {
      if (!pickerRef.current?.contains(e.target as Node)) setModal(undefined);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModal(undefined);
        pickerRef.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [modal]);
  const [completedOnly, setCompletedOnly] = useState(false),
    [withGPS, setGPS] = useState(false);
  const [hiddenOnly, showHidden] = useState(false);
  const hidden = state?.hidden || [];
  const collection = worldTrips(state?.trips || [], hidden, completedOnly);
  const lines = useLines(
    t?.stops || none,
    page === "world" ? collection : undefined,
  );
  useEffect(() => {
    if (owner && cloud) {
      const params = new URLSearchParams(location.search);
      const fragment = new URLSearchParams(location.hash.slice(1));
      if (params.has("error") || fragment.has("error")) {
        history.replaceState(null, "", base);
        setModal("settings");
        S(
          "This sign-in link is invalid or has already been used. Sign in with your Atlas password or request a fresh link.",
        );
      } else if (params.has("code")) {
        void cloud.auth.getSession().then(({ data }) => {
          history.replaceState(null, "", base);
          if (!data.session) {
            setModal("settings");
            S(
              "Open the newest email link in the browser that requested it, or use your Atlas password.",
            );
          }
        });
      }
    }
    const on = () => O(navigator.onLine),
      installFn = (e: Event) => {
        e.preventDefault();
        installPrompt(e);
      };
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    window.addEventListener("beforeinstallprompt", installFn);
    if ("serviceWorker" in navigator && import.meta.env.PROD)
      navigator.serviceWorker
        .register("./sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() => R(true))
        .catch(() => R(false));
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
      window.removeEventListener("beforeinstallprompt", installFn);
    };
  }, []);
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [detail, page, t?.id]);
  const editing = !canEdit
    ? ""
    : modal === "leg"
      ? draft?.stops[leg]?.id
      : modal === "rename"
        ? "title"
        : modal === "add"
          ? "add"
          : modal === "activity" || modal === "edit"
            ? selected
            : "";
  const collaboration = useRoom(lib.room, t?.id, editing || "", lib.sync);
  // If somebody removes a stop, don't silently redirect its open detail
  // panel to a different city. The form still has its original snapshot.
  useEffect(() => {
    if (!detail || !selected || !t || modal) return;
    const current = t.stops.find((s) => s.id === selected);
    if (!current) {
      showDetail(false);
      I("");
      D(0);
    } else if (day > current.nights) D(current.nights);
  }, [detail, selected, t, modal, day]);
  const indicators = (target?: string) => (
    <Editing people={collaboration.people} target={target} />
  );
  if (lib.error)
    return (
      <main className="notice">
        <h1>Atlas</h1>
        <p>{lib.error}</p>
        <a href={base}>Open Atlas</a>
      </main>
    );
  if (!t || !state)
    return (
      <main className="notice">
        <h1>Atlas</h1>
        <p>Opening trip…</p>
      </main>
    );
  const trip = t,
    stops = t.stops,
    index = Math.max(
      0,
      stops.findIndex((s) => s.id === selected),
    ),
    stop = stops[index],
    world = page === "world",
    tracks = world
      ? withGPS
        ? collection.flatMap((v) => v.tracks)
        : []
      : [...t.tracks, ...live];
  const total = lines.reduce((s, l) => s + lengthKm(l.path), 0);
  const open = (m?: Modal) => {
    if (m === "library") {
      showHidden(false);
      if (account) void lib.sync();
    }
    startDraft(m ? t : undefined);
    S("");
    URLset("");
    setModal(m);
  };
  const close = () => open();
  const run = async (fn: () => Promise<void>) => {
    S("");
    H(true);
    try {
      await fn();
    } catch (e) {
      S((e as Error).message);
    } finally {
      H(false);
    }
  };
  function nav(p: Page) {
    pageTo(p);
    showDetail(false);
    F(undefined);
    close();
  }
  function jump(v: Trip) {
    choose(v);
    I("");
    nav("trip");
  }
  function inspect(i: number) {
    if (!stops[i]) return;
    I(stops[i].id);
    D(0);
    pageTo("trip");
    showDetail(true);
    F(undefined);
    close();
  }
  function changeStop(s: Stop, from = trip) {
    put(
      updateRoute(
        from,
        from.stops.map((a) => (a.id === s.id ? s : a)),
      ),
      from,
    );
    close();
  }
  function enter(p?: Place) {
    P(p);
    open("add");
  }
  function activity(old?: Item, p?: Place) {
    A(old);
    P(p);
    open("activity");
  }
  function ask(label: string, action: () => void) {
    U({ label, action });
    open("confirm");
  }
  function move(i: number, n: number) {
    const s = [...stops];
    s.splice(n, 0, ...s.splice(i, 1));
    put(updateRoute(trip, s));
    I(s[n].id);
  }
  function editLeg(i: number) {
    L(i);
    open("leg");
  }
  function record(e?: Entry) {
    J(e);
    open("entry");
  }
  function pick(p: Place) {
    P(p);
    open("spot");
  }
  function addStop(s: Stop) {
    put({ ...trip, stops: [...stops, s] });
    I(s.id);
    nav("trip");
  }
  async function copy(value: string) {
    URLset(value);
    try {
      await navigator.clipboard.writeText(value);
      flash("Link copied");
    } catch {
      S("Select the link below to copy it.");
    }
  }
  const auth = !!cloud && !!account;
  const hiddenTrips = [...state.trips, ...lib.shared].filter((v) =>
    hidden.includes(v.id),
  );
  const showingHidden = hiddenOnly && hiddenTrips.length > 0;
  const sharedTrips = lib.shared.filter((v) => !hidden.includes(v.id));
  function visibility(id: string, hide: boolean) {
    lib.setHidden(id, hide);
    if (id === trip.id) {
      I("");
      D(0);
      showDetail(false);
      F(undefined);
    }
    if (modal === "options") close();
    if (!hide && hiddenTrips.length === 1) showHidden(false);
    if (modal === "library")
      requestAnimationFrame(() =>
        pickerRef.current
          ?.querySelector<HTMLButtonElement>(
            ".hiddenSwitch, .tripList button, .tripActions button",
          )
          ?.focus({ preventScroll: true }),
      );
  }
  const hideButton = (v: { id: string; title: string }) => (
    <button
      className="icon hideTrip"
      title="Hide trip"
      aria-label={"Hide " + v.title}
      onClick={() => visibility(v.id, true)}
    >
      <EyeOff size={17} />
    </button>
  );
  const manageHidden = () => {
    open("library");
    showHidden(true);
  };
  const picker = (
    <div className="tripPicker" ref={pickerRef}>
      <button
        className="back"
        aria-expanded={modal === "library"}
        aria-controls={modal === "library" ? "tripList" : undefined}
        onClick={() => open(modal === "library" ? undefined : "library")}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            open("library");
            requestAnimationFrame(() =>
              pickerRef.current
                ?.querySelector<HTMLButtonElement>(".tripList button")
                ?.focus(),
            );
          }
        }}
      >
        <FolderOpen /> My trips <ChevronDown size={14} />
      </button>
      {modal === "library" && (
        <section className="tripDropdown" id="tripList" aria-label="My trips">
          {hiddenTrips.length > 0 && (
            <button
              className="hiddenSwitch"
              aria-expanded={showingHidden}
              onClick={() => showHidden(!showingHidden)}
            >
              {showingHidden ? <ArrowLeft /> : <EyeOff />}
              {showingHidden ? "Back to my trips" : "Hidden trips"}
              <span>{hiddenTrips.length}</span>
              {!showingHidden && <ChevronRight />}
            </button>
          )}
          <div className="tripList" key={String(showingHidden)}>
            {showingHidden ? (
              <>
                <small className="hiddenHelp">
                  Hidden only for you. Sharing stays the same.
                </small>
                {hiddenTrips.map((v) => (
                  <div className="visibilityRow hiddenRow" key={v.id}>
                    <span>
                      {v.title}
                      <small>
                        {"stops" in v ? range(v) : "Shared with me"}
                      </small>
                    </span>
                    <button
                      className="text unhideTrip"
                      aria-label={"Unhide " + v.title}
                      onClick={() => visibility(v.id, false)}
                    >
                      <Eye size={16} />
                      Unhide
                    </button>
                  </div>
                ))}
              </>
            ) : (
              <>
                {state.trips
                  .filter((v) => !hidden.includes(v.id))
                  .map((v) => (
                    <div className="visibilityRow" key={v.id}>
                      <button
                        className="row"
                        key={v.id}
                        aria-current={v.id === t.id ? "true" : undefined}
                        onClick={() => {
                          jump(v);
                          pickerRef.current?.querySelector("button")?.focus();
                        }}
                      >
                        <MapIcon />
                        <div>
                          {v.title}
                          <small>
                            {v.stops.length}{" "}
                            {v.stops.length === 1 ? "stop" : "stops"} ·{" "}
                            {v.date ? range(v) : "No dates"}
                            {v.completed
                              ? " · Completed"
                              : v.sample
                                ? " · Sample"
                                : ""}
                          </small>
                        </div>
                        {v.id === t.id && <Check />}
                      </button>
                      {hideButton(v)}
                    </div>
                  ))}
                {sharedTrips.length > 0 && (
                  <>
                    <span className="sharedTitle">Shared with me</span>
                    {sharedTrips.map((v) => (
                      <div className="visibilityRow" key={v.id}>
                        <a
                          className="row"
                          href={
                            base +
                            "#member=" +
                            v.id +
                            "&mode=" +
                            (v.editing ? "edit" : "view")
                          }
                          key={v.id}
                        >
                          <Users />
                          <div>
                            {v.title}
                            <small>
                              {v.editing ? "Can edit" : "View only"}
                            </small>
                          </div>
                          <ChevronRight />
                        </a>
                        {hideButton(v)}
                      </div>
                    ))}
                  </>
                )}
                {lib.allHidden && !sharedTrips.length && (
                  <small className="hiddenHelp">All trips are hidden.</small>
                )}
              </>
            )}
          </div>
          <div className="tripActions">
            <button className="primary" onClick={() => open("new")}>
              <Plus />
              New trip
            </button>
            <label className="importTrip">
              <Upload />
              Import Atlas backup
              <input
                type="file"
                accept=".json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f)
                    void run(async () => {
                      const data = JSON.parse(await f.text());
                      if (!validTrip(data))
                        throw Error("Choose an Atlas trip backup.");
                      put({ ...data, id: uid() });
                      I("");
                      nav("trip");
                    });
                }}
              />
            </label>
            <button className="tripSettings" onClick={() => open("settings")}>
              <Settings /> Settings and offline access
            </button>

            {alert && (
              <small className="danger" role="alert">
                {alert}
              </small>
            )}
          </div>
        </section>
      )}
    </div>
  );
  const side = (
    <>
      {world ? (
        <>
          <div className="headingTop">{picker}</div>
          <h1>My world</h1>
          {hiddenTrips.length > 0 && (
            <button className="text manageHidden" onClick={manageHidden}>
              <EyeOff size={15} />
              Hidden trips ({hiddenTrips.length})
            </button>
          )}
          <div className="daytabs wrapTabs">
            {["All trips", "Completed"].map((name, i) => (
              <button
                key={name}
                aria-pressed={completedOnly === !!i}
                onClick={() => setCompletedOnly(!!i)}
              >
                {name}
              </button>
            ))}
          </div>
          {collection.length > 0 ? (
            <>
              {collection.some((v) => v.sample) && (
                <small>
                  Sample preview · Start your own trip to personalize it.
                </small>
              )}
              {collection.some((v) => v.tracks.length > 0) && (
                <label className="gpsWrap">
                  <input
                    type="checkbox"
                    checked={withGPS}
                    onChange={(e) => setGPS(e.target.checked)}
                  />
                  Include private GPS paths in map and download
                </label>
              )}
              <p>
                {collection.length} {collection.length === 1 ? "trip" : "trips"}{" "}
                · {Math.round(total).toLocaleString()} km of routes
              </p>
              <Wrap
                trips={collection}
                lines={lines}
                tracks={tracks}
                completed={completedOnly}
              />
            </>
          ) : (
            <p>
              {lib.allHidden
                ? "Unhide a trip to include its route in your travel wrap."
                : completedOnly
                  ? "Mark a trip complete in Trip options to see it here."
                  : "Add a starting point to see your travels here."}
            </p>
          )}
          {collection.map((v) => (
            <div className="visibilityRow worldRow" key={v.id}>
              <button className="row" onClick={() => jump(v)}>
                <Globe2 />
                <span>
                  {v.title}
                  <small>
                    {flag(v)} · {range(v)}
                  </small>
                </span>
                <ChevronRight />
              </button>
              {hideButton(v)}
            </div>
          ))}
        </>
      ) : lib.allHidden ? (
        <>
          <div className="between headingTop">{picker}</div>
          <div className="hiddenEmpty">
            <EyeOff size={24} />
            <h1>All trips hidden</h1>
            <p>
              Your trips and journals are still saved. Unhide a trip to see it
              here again.
            </p>
            <button className="outline" onClick={manageHidden}>
              <Eye size={17} />
              View hidden trips
            </button>
          </div>
        </>
      ) : (
        <>
          {detail && stop ? (
            <>
              <button className="back" onClick={() => nav("trip")}>
                <ArrowLeft />
                {t.title}
              </button>
              <div className="between">
                <h1>{stop.name}</h1>
                {canEdit && (
                  <button
                    className="icon"
                    title="Edit stop"
                    aria-label="Edit stop"
                    onClick={() => open("edit")}
                  >
                    <Pencil />
                  </button>
                )}
              </div>
              <p className="meta">
                <MapPin />
                {stop.country} · Day {days(t, index) + 1} · {stayText(stop)}
              </p>
              {indicators(stop.id)}
              {stop.note && (
                <div className="notes">
                  <small>
                    <Lock />
                    Personal notes
                  </small>
                  {stop.note}
                </div>
              )}
              {stop.booking && (
                <div className="notes">
                  <Lock /> {stop.booking}
                </div>
              )}
              {canEdit && (
                <div className="between order">
                  <button
                    className="soft"
                    disabled={!index}
                    onClick={() => move(index, index - 1)}
                  >
                    <ArrowUp />
                    Earlier
                  </button>
                  <button
                    className="soft"
                    disabled={index === stops.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <ArrowDown />
                    Later
                  </button>
                  <button
                    className="icon danger"
                    aria-label="Remove stop"
                    onClick={() =>
                      ask(
                        "Remove " + stop.name + " and its activities?",
                        () => {
                          put(
                            updateRoute(
                              trip,
                              stops.filter((_, i) => i !== index),
                            ),
                          );
                          I("");
                          nav("trip");
                        },
                      )
                    }
                  >
                    <Trash2 />
                  </button>
                </div>
              )}
              <div className="daytabs">
                {Array.from({ length: stop.nights + 1 }, (_, j) => (
                  <button key={j} aria-pressed={j === day} onClick={() => D(j)}>
                    {t.date
                      ? fmt(dateAt(t.date, days(t, index) + j))
                      : "Day " + (days(t, index) + j + 1)}
                  </button>
                ))}
                <button aria-pressed={day < 0} onClick={() => D(-1)}>
                  Saved ideas
                </button>
              </div>
              <h3>
                {day < 0
                  ? "Saved for later"
                  : "Day " + (days(t, index) + day + 1)}
              </h3>
              {stop.items
                .filter(
                  (x) => x.day === day || (day < 0 && x.day > stop.nights),
                )
                .sort((a, b) => (a.time || "99").localeCompare(b.time || "99"))
                .map((x) => (
                  <div className="item" key={x.id}>
                    <button disabled={!canEdit} onClick={() => activity(x)}>
                      <small>{x.time || "Anytime"}</small>
                      {x.name}
                    </button>
                    {x.xy && (
                      <button
                        className="icon"
                        aria-label="Find on map"
                        onClick={() =>
                          F({ xy: x.xy!, name: x.name, country: "" })
                        }
                      >
                        <MapPin />
                      </button>
                    )}
                    {canEdit && (
                      <button
                        className="icon danger"
                        title="Remove activity"
                        aria-label="Remove activity"
                        onClick={() =>
                          ask("Remove " + x.name + "?", () =>
                            changeStop({
                              ...stop,
                              items: stop.items.filter((i) => i !== x),
                            }),
                          )
                        }
                      >
                        <X />
                      </button>
                    )}
                    {x.publicNote && (
                      <p className="activityNote">
                        <Users size={14} aria-label="Public notes" />
                        <span>{x.publicNote}</span>
                      </p>
                    )}
                    {activityLinks(x).map((url) => (
                      <a
                        key={url.href}
                        className="activityLink"
                        href={url.href}
                        title={url.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink aria-hidden="true" />
                        <span dir="ltr">
                          {url.host +
                            (url.pathname === "/" ? "" : url.pathname) +
                            url.search +
                            url.hash}
                        </span>
                      </a>
                    ))}
                  </div>
                ))}
              {canEdit && (
                <button className="add" onClick={() => activity()}>
                  <Plus />
                  {day < 0 ? "Save an idea" : "Add activity"}
                </button>
              )}
              {owner && (
                <button className="row" onClick={() => record()}>
                  <NotebookPen />
                  Write a journal entry
                </button>
              )}
            </>
          ) : (
            <>
              <div className="between headingTop">
                {owner ? (
                  picker
                ) : (
                  <small>
                    {role === "edit" ? "Invited editor" : "Shared itinerary"}
                  </small>
                )}
                {owner && (
                  <button
                    className="icon"
                    aria-label="Trip options"
                    onClick={() => open("options")}
                  >
                    <Ellipsis />
                  </button>
                )}
              </div>
              <div className="between">
                <h1>{t.title}</h1>
                {canEdit && (
                  <button
                    className="icon"
                    aria-label="Edit trip"
                    onClick={() => open("rename")}
                  >
                    <Pencil />
                  </button>
                )}
              </div>
              <div className="meta">
                <CalendarDays />
                {range(t)}
                <span>·</span>
                {days(t) + 1} {days(t) ? "days" : "day"}
              </div>
              {indicators("title")}
              {indicators("add")}
              {t.sample && (
                <div className="demo">
                  Sample trip{" "}
                  <button onClick={() => open("new")}>
                    Start your own <ArrowRightMini />
                  </button>
                </div>
              )}
              {page === "journal" ? (
                <>
                  <div className="sectionHead">
                    <h3>Journal</h3>
                    {owner && (
                      <button className="soft" onClick={() => record()}>
                        <Plus />
                        New entry
                      </button>
                    )}
                  </div>
                  <button
                    className="outline full"
                    onClick={() => open("photos")}
                  >
                    <Camera />
                    Photos & shared album
                  </button>
                  {!t.entries.length && (
                    <p>
                      Write about a day, add a photo, or import your recorded
                      path. Journal text stays private.
                    </p>
                  )}
                  {[...t.entries]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((e) => (
                      <article className="journal" key={e.id}>
                        <div className="between">
                          <b>{e.stop || t.title}</b>
                          {owner && (
                            <button
                              className="icon"
                              aria-label="Edit entry"
                              onClick={() => record(e)}
                            >
                              <Pencil />
                            </button>
                          )}
                        </div>
                        <small>{fmt(e.date, true)}</small>
                        <p>{e.text}</p>
                        {e.photos.map((p) => (
                          <img key={p.id} src={p.src} alt={e.stop} />
                        ))}
                      </article>
                    ))}
                  {owner && (
                    <button className="add" onClick={() => open("gps")}>
                      <Navigation />
                      GPS & GPX tracks
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div className="sectionHead">
                    <h3>Itinerary</h3>
                    <span>
                      {stops.length} {stops.length === 1 ? "stop" : "stops"}
                    </span>
                  </div>
                  <div className="timeline">
                    {stops.map((s, i) => (
                      <div key={s.id}>
                        {i > 0 && (
                          <button
                            className="leg"
                            style={modeStyle(s.mode)}
                            onClick={() => editLeg(i)}
                          >
                            <Travel mode={s.mode} />
                            <span>{s.journey?.summary || s.mode}</span>
                            <em>·</em>
                            {s.journey?.minutes
                              ? duration(s.journey.minutes)
                              : Math.round(
                                  lengthKm(lines[i - 1].path),
                                ).toLocaleString() + " km"}
                            <ChevronRight size={14} />
                          </button>
                        )}
                        <button
                          className={
                            "station " + (i === index ? "current" : "")
                          }
                          onClick={() => inspect(i)}
                        >
                          <b>{i + 1}</b>
                          <div>
                            <strong>{s.name}</strong>
                            {indicators(s.id)}
                            <small>
                              <span className="dayLabel">
                                Day {days(t, i) + 1}
                              </span>{" "}
                              ·{" "}
                              {t.date &&
                                fmt(dateAt(t.date, days(t, i))) + " · "}
                              {stayText(s)}
                            </small>
                          </div>
                          <ChevronRight size={18} />
                        </button>
                      </div>
                    ))}
                  </div>
                  {canEdit && (
                    <button className="add" onClick={() => enter()}>
                      <Plus />
                      {stops.length ? "Add stop" : "Set starting point"}
                    </button>
                  )}
                  {stops.length > 1 && (
                    <div className="distance">
                      <Route size={18} /> {Math.round(total).toLocaleString()}{" "}
                      km <span>·</span>{" "}
                      {lines.some((l) => l.kind !== "route")
                        ? "Estimated distance"
                        : "Mapped distance"}
                    </div>
                  )}
                  {role !== "copy" && (
                    <button
                      className="outline full"
                      onClick={() => open("photos")}
                    >
                      <Camera />
                      Photos & shared album
                    </button>
                  )}
                  {!owner &&
                    t.entries.map((e) =>
                      e.photos.map((p) => (
                        <img
                          className="sharedPhoto"
                          key={p.id}
                          src={p.src}
                          alt={e.stop}
                        />
                      )),
                    )}
                </>
              )}
            </>
          )}
        </>
      )}
    </>
  );
  let heading = "",
    body: ReactNode = null;
  const original = draft || t;
  const originalIndex = Math.max(
    0,
    original.stops.findIndex((s) => s.id === selected),
  );
  const originalStop = original.stops[originalIndex];
  switch (modal) {
    case "photos":
      heading = "Trip photos";
      body = (
        <Album
          key={t.id}
          trip={t}
          connected={owner ? auth && !!state.rev[t.id] : !!cloud}
        />
      );
      break;
    case "new":
    case "rename":
      heading = modal === "new" ? "New trip" : "Edit trip";
      body = (
        <TripForm
          old={modal === "new" ? undefined : original}
          done={(v) => {
            put(v, modal === "new" ? undefined : original);
            I("");
            nav("trip");
            if (!v.stops.length) enter();
          }}
        />
      );
      break;
    case "add":
    case "edit":
      heading =
        modal === "edit"
          ? "Edit " + originalStop?.name
          : stops.length
            ? "Add stop"
            : "Starting point";
      body = (
        <StopForm
          day={(modal === "edit" ? days(original, originalIndex) : days(t)) + 1}
          start={stops.length === 0}
          existing={modal === "edit" ? originalStop : undefined}
          place={place}
          save={(s) => {
            if (modal === "add") addStop(s);
            else {
              changeStop(s, original);
              D(0);
            }
          }}
          privateFields={owner}
        />
      );
      break;
    case "leg":
      heading = canEdit ? "Travel options" : "Journey details";
      body = original.stops[leg] && (
        <LegForm
          locked={!canEdit}
          t={original}
          i={leg}
          save={(mode, journey) => {
            put(
              {
                ...original,
                stops: original.stops.map((s, i) =>
                  i === leg ? { ...s, mode, journey } : s,
                ),
              },
              original,
            );
            close();
          }}
        />
      );
      break;
    case "spot":
      heading = place?.name || "Map pin";
      body = place && (
        <div className="stack">
          <p>{place.country}</p>
          <button className="primary" onClick={() => enter(place)}>
            <Plus />
            Add as {stops.length ? "a stop" : "starting point"}
          </button>
          {stop && (
            <button
              className="outline"
              onClick={() => {
                inspect(index);
                D(-1);
                activity(undefined, place);
              }}
            >
              <Heart />
              Save in {stop.name}
            </button>
          )}
          <button
            className="outline"
            onClick={() => {
              F(place);
              close();
            }}
          >
            <MapPin />
            Show on map
          </button>
        </div>
      );
      break;
    case "activity":
      heading = item ? "Edit activity" : "New activity";
      body = originalStop && (
        <ActivityForm
          offset={days(original, originalIndex)}
          stop={originalStop}
          old={item}
          place={place}
          day={day}
          save={(x) => {
            changeStop(
              {
                ...originalStop,
                items: item
                  ? originalStop.items.map((v) => (v.id === x.id ? x : v))
                  : [...originalStop.items, x],
              },
              original,
            );
            D(x.day);
          }}
        />
      );
      break;
    case "entry":
      heading = entry ? "Edit entry" : "New journal entry";
      body = (
        <>
          <JournalForm
            t={original}
            selected={originalIndex}
            old={entry}
            save={(v) => {
              put(
                {
                  ...original,
                  entries: [
                    v,
                    ...original.entries.filter((e) => v.id !== e.id),
                  ],
                },
                original,
              );
              nav("journal");
            }}
          />
          {entry && (
            <button
              className="text danger"
              onClick={() =>
                ask("Delete this journal entry?", () => {
                  put({
                    ...t,
                    entries: t.entries.filter((e) => entry.id !== e.id),
                  });
                  close();
                })
              }
            >
              Delete entry
            </button>
          )}
        </>
      );
      break;
    case "options":
      heading = t.title;
      body = (
        <div className="stack">
          <button className="row" onClick={() => open("rename")}>
            <Pencil />
            Edit title and dates
          </button>
          <button
            className="row"
            onClick={() => {
              put({ ...t, completed: !t.completed });
              close();
              flash(
                t.completed
                  ? "Moved to planned trips"
                  : "Added to your world map",
              );
            }}
          >
            <CheckCircle2 />
            {t.completed ? "Mark as planned" : "Mark trip complete"}
          </button>
          <button className="row" onClick={() => visibility(t.id, true)}>
            <EyeOff />
            <span>
              Hide trip
              <small>
                Hide from your list, map and travel wrap. Sharing stays the
                same.
              </small>
            </span>
          </button>
          <button className="row" onClick={() => open("gps")}>
            <Navigation />
            GPS tracking & GPX import
          </button>
          <button
            className="row"
            onClick={() => {
              download(t);
              close();
            }}
          >
            <Download />
            Export private backup
          </button>
          <button className="row" onClick={() => open("settings")}>
            <Settings />
            Settings & offline access
          </button>
          <button
            className="row danger"
            onClick={() =>
              ask("Delete “" + t.title + "” and its journal?", () =>
                run(async () => {
                  await lib.remove(t);
                  I("");
                  nav("trip");
                }),
              )
            }
          >
            <Trash2 />
            Delete trip
          </button>
        </div>
      );
      break;
    case "confirm":
      heading = confirmAction?.label || "Confirm";
      body = (
        <div className="two">
          <button className="outline" onClick={close}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={pending}
            onClick={confirmAction?.action}
          >
            Confirm
          </button>
        </div>
      );
      break;
    case "gps":
      heading = "GPS & recorded paths";
      body = (
        <div className="stack">
          <p>
            Import a GPX track from a watch or phone. Your recordings stay
            private.
          </p>
          <label className="file">
            <Upload />
            Import GPX
            <input
              type="file"
              accept=".gpx,application/gpx+xml"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file)
                  void run(async () => {
                    const track = parseGpx(await file.text(), file.name);
                    put({ ...t, tracks: [...t.tracks, track] });
                    close();
                    flash("Recorded route imported");
                  });
              }}
            />
          </label>
          {t.tracks.map((track) => (
            <div className="row" key={track.id}>
              <Route />
              <span>
                {track.name}
                <small>
                  {track.parts
                    .reduce((sum, p) => sum + lengthKm(p), 0)
                    .toFixed(1)}{" "}
                  km
                </small>
              </span>
              <button
                className="icon danger"
                aria-label="Remove track"
                onClick={() =>
                  ask("Remove this GPS track?", () => {
                    put({ ...t, tracks: t.tracks.filter((x) => x !== track) });
                    close();
                  })
                }
              >
                <Trash2 />
              </button>
            </div>
          ))}
          <h3>Live recording</h3>
          <p>
            Use{" "}
            <a
              href="https://www.traccar.org/client/"
              target="_blank"
              rel="noreferrer"
            >
              Traccar Client
            </a>{" "}
            with your private upload URL. Enable offline buffering. Never send
            your route to the demo server.
          </p>
          {auth ? (
            <>
              {links?.device ? (
                <>
                  <small>Private device URL · Keep this secret</small>
                  <input
                    readOnly
                    value={trackingUrl(links.device)}
                    onFocus={(e) => e.target.select()}
                  />
                  <p>
                    {fixes.length
                      ? "Last fix " +
                        new Date(fixes.at(-1)![2]).toLocaleString()
                      : "Waiting for a fix"}
                  </p>
                  <button
                    className="outline"
                    onClick={() =>
                      run(async () => {
                        if (live.length)
                          put({
                            ...t,
                            tracks: [
                              ...t.tracks,
                              {
                                ...live[0],
                                id: uid(),
                                name: "Recording " + isoDate(new Date()),
                              },
                            ],
                          });
                        await lib.access("device", false);
                      })
                    }
                  >
                    Stop and save path
                  </button>
                </>
              ) : (
                <button
                  className="primary"
                  disabled={pending}
                  onClick={() => run(() => lib.access("device", true))}
                >
                  Pair device
                </button>
              )}
            </>
          ) : (
            <button className="outline" onClick={() => open("settings")}>
              Cloud setup required
            </button>
          )}
        </div>
      );
      break;
    case "share":
      heading = "Share itinerary";
      body = (
        <div className="stack">
          <p>
            Share the itinerary, dates, routes, public activity notes and links.
            Personal notes, booking references, journal text, and GPS tracks
            stay on your side. Everyone with a live link can see the shared
            album. Editors can add photos.
          </p>
          <button
            className="primary"
            onClick={() => run(() => copy(snapshot(t)))}
          >
            <Copy />
            Copy snapshot link
          </button>
          <small>
            This copy excludes photos and future changes. Anyone with the link
            can read it.
          </small>
          {url && (
            <input
              aria-label="Share link"
              readOnly
              value={url}
              onClick={(e) => e.currentTarget.select()}
            />
          )}
          <button
            className="outline"
            disabled={pending || lines.some((l) => l.pending)}
            onClick={() => run(() => itinerary(t, lines))}
          >
            <Download />
            {pending ? "Preparing…" : "Download itinerary PDF"}
          </button>
          <small>
            Includes the route map, travel details, activities, public notes and
            links. No Atlas account is needed to read the file.
          </small>
          <button
            className="outline"
            onClick={() => {
              close();
              setTimeout(() => window.print(), 100);
            }}
          >
            <Printer />
            Print itinerary
          </button>
          {auth && <ShareMembers key={t.id} tripId={t.id} sync={lib.sync} />}
          {auth ? (
            (["viewer", "editor"] as const).map((k) => (
              <div key={k}>
                <h3>
                  {k === "viewer" ? "Live view-only link" : "Invite editors"}
                </h3>
                <p>
                  {k === "viewer"
                    ? "Anyone with this link sees saved updates and shared photos."
                    : "Plan together in real time. Anyone with this link can edit. Share only with trusted friends."}
                </p>
                <div className="two">
                  {links?.[k] ? (
                    <>
                      <button
                        className="outline"
                        onClick={() =>
                          copy(
                            base +
                              "#" +
                              (k === "viewer" ? "view" : "edit") +
                              "=" +
                              links[k],
                          )
                        }
                      >
                        Copy link
                      </button>
                      <button
                        className="outline danger"
                        onClick={() =>
                          run(async () => {
                            await lib.access(k, false);
                            URLset("");
                          })
                        }
                      >
                        Disable link
                      </button>
                    </>
                  ) : (
                    <button
                      className="outline"
                      disabled={pending}
                      onClick={() => run(() => lib.access(k, true))}
                    >
                      Enable link
                    </button>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="cloudbox">
              <h3>Live links & collaborators</h3>
              <p>
                {cloud
                  ? "Sign in to sync changes and invite editors."
                  : "Connect Atlas Cloud to update shared links and invite friends to edit."}
              </p>
              <button className="text" onClick={() => open("settings")}>
                Cloud settings <ChevronRight />
              </button>
            </div>
          )}
        </div>
      );
      break;
    case "settings":
      heading = "Settings";
      body = (
        <div className="stack">
          <h3>Appearance</h3>
          <div className="themeOptions" role="group" aria-label="Appearance">
            {(
              [
                ["light", "Light", Sun],
                ["dark", "Dark", Moon],
                ["system", "System", Monitor],
              ] as const
            ).map(([option, name, Icon]) => (
              <button
                key={option}
                aria-pressed={theme.choice === option}
                onClick={() => theme.choose(option)}
              >
                <Icon />
                {name}
              </button>
            ))}
          </div>
          <h3>
            <Cloud /> Atlas Cloud
          </h3>
          {cloud ? (
            <>
              {account && (
                <p>
                  {account} · {lib.status}
                </p>
              )}
              {lib.admin && account && <Invitations />}
              {account ? (
                <details>
                  <summary>Change password</summary>
                  <OwnerAccess key={account} account={account} />
                </details>
              ) : (
                <OwnerAccess key="signin" account="" />
              )}
              {account && (
                <>
                  <button
                    className="outline"
                    onClick={() =>
                      run(async () => {
                        const { error } = await cloud!.auth.signOut({
                          scope: "local",
                        });
                        if (error) throw error;
                        location.reload();
                      })
                    }
                  >
                    Sign out
                  </button>
                  <small>
                    Offline copies stay in this browser under your account.
                  </small>
                </>
              )}
            </>
          ) : (
            <>
              <p>
                Trips are saved in this browser. Live links, editor access, and
                phone tracking require a private Supabase connection.
              </p>
              <a
                href={project + "#cloud-setup"}
                target="_blank"
                rel="noreferrer"
              >
                Cloud setup guide <ExternalLink />
              </a>
            </>
          )}
          <h3>
            <Download /> Offline access
          </h3>
          <p>
            {ready
              ? "App, offline map overview, and saved trips are available on this device."
              : "Keep Atlas open online while the offline map downloads. Reload to check readiness."}{" "}
            Street detail, online searches and live updates require internet.
          </p>
          {install ? (
            <button className="outline" onClick={() => install.prompt()}>
              Install Atlas
            </button>
          ) : (
            <small>
              To install, use Add to Home Screen or Install app in your browser
              menu.
            </small>
          )}
          <button className="outline" onClick={() => download(t)}>
            Back up current trip
          </button>
          <button className="text" onClick={() => open("info")}>
            About Atlas and map data
          </button>
        </div>
      );
      break;
    case "info":
      heading = "About Atlas";
      body = (
        <div className="stack">
          <p>
            Atlas is an open-source trip planner. Its route lines are for
            planning. Confirm tickets and timetables with the operator.
          </p>
          <a href={project}>Code & contact</a>
          <a href="https://transitous.org/sources/">Transitous data sources</a>
          <a href="https://www.openstreetmap.org/copyright">
            © OpenStreetMap contributors
          </a>
          <a href="https://www.naturalearthdata.com/">
            Natural Earth · cities, land, rail & water
          </a>
          <a href="https://ourairports.com/data/">
            OurAirports · airport directory
          </a>
          <a href="https://openfreemap.org/">OpenFreeMap & OpenMapTiles</a>
        </div>
      );
      break;
  }
  return (
    <>
      <div className="application">
        <header>
          <button className="brand" onClick={() => nav("trip")}>
            <img alt="" src="./atlas.svg" />
            Atlas
          </button>
          {owner ? (
            <nav>
              {(
                [
                  ["trip", "Planner", MapIcon],
                  ["journal", "Journal", BookOpen],
                  ["world", "My world", Globe2],
                ] as const
              ).map(([p, label, Icon]) => (
                <button
                  key={p}
                  aria-pressed={page === p}
                  onClick={() => nav(p)}
                >
                  <Icon />
                  {label}
                </button>
              ))}
            </nav>
          ) : sharedId ? (
            <a className="accountLink" href={base}>
              <ArrowLeft size={15} />
              <span>My trips · </span>
              {role === "edit" ? "Editor" : "Viewer"}
            </a>
          ) : (
            <small>
              {role === "edit" ? "Editing shared trip" : "View only"}
            </small>
          )}
          <div className="headTools">
            {lib.room && !world ? (
              <Participants
                key={lib.room}
                live={collaboration}
                online={online}
                status={lib.status}
                trip={t}
              />
            ) : (
              <span className="sync">
                {online ? <CheckCircle2 /> : <CloudOff />}
                {online ? lib.status : "Offline"}
              </span>
            )}
            <button
              className="icon themeToggle"
              aria-label={
                theme.dark ? "Switch to light mode" : "Switch to dark mode"
              }
              title={
                theme.dark ? "Switch to light mode" : "Switch to dark mode"
              }
              onClick={() => theme.choose(theme.dark ? "light" : "dark")}
            >
              {theme.dark ? <Sun /> : <Moon />}
            </button>
            {owner ? (
              <>
                {world || lib.allHidden ? (
                  <button className="primary" onClick={() => open("new")}>
                    <Plus />
                    New trip
                  </button>
                ) : (
                  <button className="primary" onClick={() => open("share")}>
                    <Share2 />
                    Share
                  </button>
                )}
                <button
                  className={cloud && !account ? "signInButton" : "circle"}
                  aria-label={
                    cloud && !account ? "Sign in or open Settings" : "Settings"
                  }
                  onClick={() => open("settings")}
                >
                  <UserRound />
                  {cloud && !account && <span>Sign in</span>}
                </button>
              </>
            ) : (
              <button className="outline" onClick={() => window.print()}>
                <Printer />
                Print
              </button>
            )}
          </div>
        </header>
        <main>
          <aside ref={scroller}>{side}</aside>
          <section className="mapArea" aria-label="Trip map">
            <AtlasMap
              dark={theme.dark}
              stops={stops}
              selected={index}
              lines={lines}
              tracks={tracks}
              onSelect={inspect}
              onPlace={canEdit && !world && !lib.allHidden ? pick : undefined}
              world={world ? collection : undefined}
              onWorld={jump}
              focus={lib.allHidden ? undefined : focus}
              notify={flash}
            />
            {!world && canEdit && !lib.allHidden && (
              <div className="mapSearch">
                <SearchBox hint="Search for a place" pick={pick} />
              </div>
            )}
            <button className="source" onClick={() => open("info")}>
              Transitous · Info
            </button>
          </section>
        </main>
      </div>
      {modal && modal !== "library" && (
        <Dialog key={modal} title={heading} close={close}>
          {indicators(editing)}
          {body}
          {message && (
            <p className="modalStatus" role="status">
              {message}
            </p>
          )}
          {alert && (
            <p className="danger" role="alert">
              {alert}
            </p>
          )}
        </Dialog>
      )}
      {lib.conflict && (
        <ReviewEdits
          key={lib.conflict.local.id}
          review={lib.conflict}
          resolve={lib.resolve}
          backup={() => download(lib.conflict!.local)}
        />
      )}
      {message && !modal && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
      <section className="print">
        <h1>Atlas · {t.title}</h1>
        <p>{range(t)}</p>
        {stops.map((s, i) => (
          <article key={s.id}>
            {i > 0 && (
              <p>
                ↓ {s.mode} {s.journey?.summary}
              </p>
            )}
            <h2>
              Day {days(t, i) + 1} · {s.name} ·{" "}
              {fmt(dateAt(t.date, days(t, i)))}
            </h2>
            {s.items.map((x) => (
              <p key={x.id}>
                {x.day < 0
                  ? "Saved idea"
                  : "Day " +
                    (days(t, i) + x.day + 1) +
                    " · " +
                    fmt(dateAt(t.date, days(t, i) + x.day))}{" "}
                {x.time} {x.name}
                {x.publicNote && (
                  <span className="printedNote">{x.publicNote}</span>
                )}
                {activityLinks(x).map((url) => (
                  <a
                    className="printedNote"
                    href={url.href}
                    key={url.href}
                    rel="noreferrer"
                  >
                    {url.href}
                  </a>
                ))}
              </p>
            ))}
          </article>
        ))}
      </section>
    </>
  );
}
function ArrowRightMini() {
  return <ArrowUpRight size={14} />;
}
import { ArrowUpRight } from "lucide-react";
createRoot(document.getElementById("root")!).render(<Session />);
