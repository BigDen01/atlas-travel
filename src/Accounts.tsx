import { useEffect, useState, type FormEvent } from "react";
import {
  UserPlus,
  Users,
  ChevronDown,
  Copy,
  Check,
  ArrowLeft,
} from "lucide-react";
import { cloud, rpc, base, invite } from "./cloud";
import "./accounts.css";

function message(e: unknown) {
  return e instanceof Error
    ? e.message
    : "Check your connection and try again.";
}
export function Join({ signedIn }: { signedIn: boolean }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [created, done] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!cloud || busy) return;
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim(),
      password = String(form.get("password"));
    setBusy(true);
    setError("");
    try {
      if (password !== form.get("confirm"))
        throw Error("Passwords don’t match.");
      if (new TextEncoder().encode(password).length > 72)
        throw Error("Choose a password up to 72 bytes long.");
      if (!created) {
        const { error } = await cloud.functions.invoke("atlas-join", {
          body: { email, password, code: invite },
        });
        if (error) {
          const details = await error.context?.json?.().catch(() => null);
          throw Error(
            details?.message ||
              "Registration unavailable. Check your connection or request a new invite.",
          );
        }
        done(true);
      }
      const { error } = await cloud.auth.signInWithPassword({
        email,
        password,
      });
      if (error)
        throw Error(
          "Account created. Sign in with your new email and password.",
        );
      location.replace(base);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="joinPage">
      <section>
        <a href={base} className="brand">
          <img src="./atlas.svg" alt="" />
          Atlas
        </a>
        <h1>{created ? "Welcome to Atlas" : "Your Atlas invitation"}</h1>
        {signedIn ? (
          <>
            <p>
              You’re already signed in. Open your own library or sign out before
              accepting another invitation.
            </p>
            <button
              className="outline"
              onClick={() => cloud?.auth.signOut({ scope: "local" })}
            >
              Sign out of this browser
            </button>
          </>
        ) : (
          <>
            <p>
              Use the email your invitation was created for. Your trips and
              journal start private.
            </p>
            <form onSubmit={submit}>
              <label>
                Invited email
                <input
                  required
                  name="email"
                  type="email"
                  autoComplete="username"
                />
              </label>
              <label>
                Password
                <input
                  required
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                  placeholder="At least 12 characters"
                />
              </label>
              <label>
                Confirm password
                <input
                  required
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                />
              </label>
              {error && (
                <p role="alert" className="danger">
                  {error}
                </p>
              )}
              <button className="primary" disabled={!cloud || busy}>
                {busy
                  ? "Please wait…"
                  : created
                    ? "Sign in"
                    : "Create my account"}
              </button>
            </form>
          </>
        )}
        <a href={base}>
          <ArrowLeft size={15} /> Back to Atlas
        </a>
      </section>
    </main>
  );
}
type Dashboard = {
  pending: { email: string; id: string; expires: string }[];
  database: number;
  storage: number;
  members: number;
  trips: number;
  photos: number;
};
export function Invitations() {
  const [open, toggle] = useState(false),
    [info, show] = useState<Dashboard>(),
    [link, setLink] = useState(""),
    [recipient, setRecipient] = useState(""),
    [notice, notify] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    try {
      show(await rpc("invites"));
    } catch (e) {
      notify(message(e));
    }
  }
  useEffect(() => {
    if (open) void load();
  }, [open]);
  async function issue(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const address = String(new FormData(form).get("address"))
      .trim()
      .toLowerCase();
    setBusy(true);
    notify("");
    setLink("");
    try {
      const code = await rpc("invite", { address });
      setRecipient(address);
      setLink(base + "#join=" + code);
      form.reset();
      await load();
    } catch (e) {
      notify(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="members">
      <button
        className="outline"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <UserPlus size={17} />
        Invite people to Atlas
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="accountPanel">
          <p>
            Create a private account invitation. Only you can add members. Your
            trips stay private until you share them.
          </p>
          <form onSubmit={issue}>
            <label>
              Email address
              <input
                required
                type="email"
                name="address"
                placeholder="friend@example.com"
                autoComplete="off"
              />
            </label>
            <button disabled={busy} className="primary">
              Create invitation
            </button>
          </form>
          {link && (
            <div className="inviteResult">
              <strong>Send privately to {recipient}</strong>
              <small>
                One use · valid for 7 days. Atlas doesn’t send an email. This
                replaces earlier invitations for this address.
              </small>
              <input
                aria-label="Account invitation link"
                readOnly
                value={link}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                className="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    notify("Invitation copied");
                  } catch {
                    notify("Select and copy the link above.");
                  }
                }}
              >
                <Copy size={15} />
                Copy invitation
              </button>
            </div>
          )}
          {notice && <p role="status">{notice}</p>}
          {info && (
            <>
              {!!info.pending.length && <strong>Pending invitations</strong>}
              {info.pending.map((p) => (
                <div key={p.id} className="memberLine">
                  <div>
                    {p.email}
                    <small>
                      Expires {new Date(p.expires).toLocaleDateString()}
                    </small>
                  </div>
                  <button
                    className="text danger"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await rpc("cancel", { invitation: p.id });
                        if (recipient === p.email) setLink("");
                        notify("Invitation canceled");
                        await load();
                      } catch (e) {
                        notify(message(e));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Cancel
                  </button>
                </div>
              ))}
              <div className="usage">
                <strong>Project usage</strong>
                <small>
                  {info.members} accounts · {info.trips} trips · {info.photos}{" "}
                  album photos
                </small>
                <progress max={500} value={info.database / 1000000} />
                <small>
                  {(info.database / 1000000).toFixed(1)} MB of 500 MB database
                  space
                </small>
                <progress max={900} value={info.storage / 1000000} />
                <small>
                  {(info.storage / 1000000).toFixed(1)} MB of 900 MB album
                  budget
                </small>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
type Person = { email: string; editing: boolean };
export function ShareMembers({
  tripId,
  sync,
}: {
  tripId: string;
  sync: () => Promise<void>;
}) {
  const [people, list] = useState<Person[]>([]),
    [notice, notify] = useState(""),
    [busy, setBusy] = useState(false),
    [open, toggle] = useState(false);
  async function load() {
    try {
      list(await rpc("people", { trip_id: tripId }));
    } catch (e) {
      notify(message(e));
    }
  }
  useEffect(() => {
    if (open) void load();
  }, [open, tripId]);
  async function change(address: string, permission: string) {
    if (busy) return;
    setBusy(true);
    notify("");
    try {
      await sync();
      await rpc("share", { trip_id: tripId, address, permission });
      await load();
      void sync();
      notify(
        permission === "remove"
          ? "Account access removed. Existing links still work until disabled."
          : "Saved to their Shared with me list.",
      );
    } catch (e) {
      notify(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="members">
      <button
        className="outline"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Users size={16} />
        Share with Atlas members
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="accountPanel">
          <p>
            Give someone access through their Atlas account. They’ll find this
            trip in My trips. No email is sent.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              void change(
                String(form.get("email")),
                String(form.get("permission")),
              );
            }}
          >
            <label>
              Member email
              <input
                required
                type="email"
                name="email"
                placeholder="friend@example.com"
              />
            </label>
            <div className="two">
              <select aria-label="Permission" name="permission">
                <option value="view">Can view</option>
                <option value="edit">Can edit</option>
              </select>
              <button className="primary" disabled={busy}>
                <Check size={15} />
                Share trip
              </button>
            </div>
          </form>
          {people.map((p) => (
            <div className="memberLine" key={p.email}>
              <span>{p.email}</span>
              <select
                aria-label={"Access for " + p.email}
                disabled={busy}
                onChange={(e) => change(p.email, e.target.value)}
                value={p.editing ? "edit" : "view"}
              >
                <option value="view">Can view</option>
                <option value="edit">Can edit</option>
                <option value="remove">Remove</option>
              </select>
            </div>
          ))}
          {notice && <small role="status">{notice}</small>}
        </div>
      )}
    </div>
  );
}
