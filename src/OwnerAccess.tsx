import { useState, useEffect } from "react";
import { base, cloud } from "./cloud";

export function OwnerAccess({ account }: { account: string }) {
  const [emailLink, toggle] = useState(false);
  const [busy, start] = useState(false),
    [error, fail] = useState(""),
    [notice, note] = useState("");
  const [until, reset] = useState(() =>
    Number(localStorage.getItem("atlas.emailRetry") || 0),
  );
  const [now, tick] = useState(Date.now);
  const wait = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => tick(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [wait, now]);
  function cooldown(secs: number) {
    const time = Date.now() + secs * 1000;
    reset(time);
    tick(Date.now());
    localStorage.setItem("atlas.emailRetry", String(time));
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!cloud || busy) return;
        const form = e.currentTarget,
          f = new FormData(form),
          email = String(f.get("email") || "").trim(),
          password = String(f.get("password") || "");
        start(true);
        fail("");
        note("");
        try {
          if (account) {
            if (password !== f.get("confirm"))
              throw Error("The two passwords don’t match.");
            if (new TextEncoder().encode(password).length > 72)
              throw Error("Choose a password up to 72 bytes long.");
            const { error } = await cloud.auth.updateUser({ password });
            if (error) throw error;
            form.reset();
            note(
              "Password saved. Use it with your email on your other devices.",
            );
          } else if (emailLink) {
            if (wait) return;
            const { error } = await cloud.auth.signInWithOtp({
              email,
              options: { shouldCreateUser: false, emailRedirectTo: base },
            });
            if (error) {
              if (error.status === 429) {
                cooldown(60);
                throw Error(
                  "Supabase has paused email delivery. Use your password or wait up to an hour before requesting another link.",
                );
              }
              if (error.status === 422)
                throw Error(
                  "Enter the email registered for your Atlas account.",
                );
              throw error;
            }
            cooldown(60);
            note(
              "Open only the newest link in this browser and profile. If it has already been used, sign in with your password.",
            );
          } else {
            const { error } = await cloud.auth.signInWithPassword({
              email,
              password,
            });
            if (error) throw error;
          }
        } catch (err) {
          fail((err as Error).message);
        } finally {
          start(false);
        }
      }}
    >
      {account ? (
        <>
          <b>Set your Atlas password</b>
          <input
            type="hidden"
            autoComplete="username"
            name="email"
            value={account}
          />
          <label>
            New password
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={72}
              required
              placeholder="At least 12 characters"
            />
          </label>
          <label>
            Confirm new password
            <input
              type="password"
              name="confirm"
              autoComplete="new-password"
              minLength={12}
              maxLength={72}
              required
            />
          </label>
          <button disabled={busy} className="primary">
            {busy ? "Saving…" : "Save password"}
          </button>
        </>
      ) : (
        <>
          <label>
            Atlas email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          {!emailLink && (
            <label>
              Atlas password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
          )}
          <small>
            {emailLink
              ? "Open the newest link in this same browser. Requesting another link can invalidate the previous one."
              : "Accounts are invite-only. Signing in opens your private library. Signed-out trips stay separate on this device."}
          </small>
          <button
            className="primary"
            disabled={busy || (emailLink && wait > 0)}
          >
            {busy
              ? "Please wait…"
              : emailLink
                ? wait
                  ? "Wait " + wait + "s"
                  : "Email sign-in link"
                : "Sign in"}
          </button>
          <button
            className="text"
            type="button"
            disabled={busy}
            onClick={() => {
              toggle(!emailLink);
              fail("");
              note("");
            }}
          >
            {emailLink ? "Use password" : "Use an email link instead"}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}
