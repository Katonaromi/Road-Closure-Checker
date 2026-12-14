import { useEffect, useRef, useState } from "react";
import {
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { auth, configured, deadline } from "../services/firebase";
import { listAdmin, write, type Operation } from "../services/closures";
import { saudi, validate, type Closure, type Input } from "../domain/rules";
import { forwarded, type ReportGroup } from "../domain/reports";
import { listReportGroups, resolveReportGroup } from "../services/reports";
const blank = {
  road: "",
  section: "",
  reason: "",
  source: "",
  lat: "",
  lng: "",
};
const labels = {
  road: "Road name",
  section: "Affected section / direction",
  reason: "Reason",
  source: "Source description",
  lat: "Latitude",
  lng: "Longitude",
};
type Form = typeof blank;
export function AdminPanel() {
  const [admin, setAdmin] = useState(false),
    [signed, setSigned] = useState(false),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [message, setMessage] = useState(""),
    [records, setRecords] = useState<Closure[]>([]),
    [recordsLoading, setRecordsLoading] = useState(false),
    [form, setForm] = useState<Form>(blank),
    [editing, setEditing] = useState<Closure | null>(null),
    [errors, setErrors] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState<Operation | null>(null),
    [reason, setReason] = useState(""),
    [groups, setGroups] = useState<ReportGroup[]>([]),
    [fromGroup, setFromGroup] = useState<ReportGroup | null>(null);
  const authEpoch = useRef(0);
  const identity = useRef<string | null>(null);
  const adminAccess = useRef(false);
  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (u) => {
      const epoch = ++authEpoch.current;
      const changed = identity.current !== (u?.uid ?? null);
      identity.current = u?.uid ?? null;
      setSigned(!!u);
      adminAccess.current = false;
      setAdmin(false);
      setRecords([]);
      setGroups([]);
      if (changed) {
        setFromGroup(null);
        setEditing(null);
        setPending(null);
        setForm(blank);
        setPassword("");
      }
      if (u)
        try {
          const role =
            (await deadline(u.getIdTokenResult())).claims.admin === true;
          if (epoch !== authEpoch.current) return;
          adminAccess.current = role;
          setAdmin(role);
          if (!role)
            setMessage("This account does not have the administrator role.");
        } catch {
          if (epoch === authEpoch.current)
            setMessage("Session unavailable. Sign in again.");
        }
    });
    return () => {
      authEpoch.current++;
      adminAccess.current = false;
      unsubscribe();
    };
  }, []);
  async function reload() {
    setRecordsLoading(true);
    try {
      const uid = auth.currentUser?.uid;
      const epoch = authEpoch.current;
      const [result, reportGroups] = await Promise.all([
        listAdmin(),
        listReportGroups(),
      ]);
      if (
        uid &&
        auth.currentUser?.uid === uid &&
        epoch === authEpoch.current &&
        adminAccess.current
      ) {
        setRecords(result);
        setGroups(reportGroups);
      }
    } catch {
      setMessage("Management data unavailable. Retry loading records.");
    } finally {
      setRecordsLoading(false);
    }
  }
  useEffect(() => {
    if (admin) void reload();
  }, [admin]);
  async function execute(op: Operation) {
    setPending(op);
    setBusy(true);
    setMessage("Saving — waiting for database acknowledgement…");
    try {
      await deadline(write(op));
      if (op.action === "create" && fromGroup) {
        await resolveReportGroup(fromGroup.id, "Handled", op.closureId);
        setFromGroup(null);
      }
      setMessage("Change confirmed by database.");
      setPending(null);
      setEditing(null);
      setForm(blank);
      await reload();
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : "Change failed; retry the same operation.",
      );
      if (
        e instanceof Error &&
        (e.message.startsWith("Record changed.") ||
          e.message.includes("cannot be") ||
          e.message.startsWith("Only ") ||
          e.message.startsWith("This record") ||
          ("code" in e && e.code === "permission-denied"))
      ) {
        setPending(null);
      }
    } finally {
      setBusy(false);
    }
  }
  function submit() {
    const input: Input = {
      road: form.road,
      section: form.section,
      reason: form.reason,
      source: form.source,
      lat: form.lat.trim() ? Number(form.lat) : NaN,
      lng: form.lng.trim() ? Number(form.lng) : NaN,
    };
    const e = validate(input);
    setErrors(e);
    if (Object.keys(e).length) return;
    void execute({
      id: crypto.randomUUID(),
      closureId: editing?.id ?? crypto.randomUUID(),
      version: editing?.version ?? 0,
      action: editing ? "edit" : "create",
      input,
    });
  }
  function action(c: Closure, a: Operation["action"]) {
    if (
      (a === "close" || a === "delete") &&
      !window.confirm(`${a === "close" ? "Close" : "Remove"} ${c.road}?`)
    )
      return;
    if (a === "reject" && (!reason.trim() || [...reason.trim()].length > 500)) {
      setMessage("Enter a rejection reason of 1–500 characters.");
      return;
    }
    void execute({
      id: crypto.randomUUID(),
      closureId: c.id,
      version: c.version,
      action: a,
      reason,
    });
  }
  return (
    <section className="admin">
      <h2>Administrator workspace</h2>
      <p>
        Provisioned team accounts only. All changes require review before
        publication. Published closures stay active until closed or removed.
      </p>
      {!admin ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setMessage("Signing in…");
            try {
              if (!configured) throw Error();
              await deadline(signInWithEmailAndPassword(auth, email, password));
              setMessage("Signed in. An administrator role is required.");
            } catch {
              setMessage(
                "Sign-in failed. Check credentials, role, connection and configuration, then retry.",
              );
            } finally {
              setPassword("");
              setBusy(false);
            }
          }}
        >
          <label>
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          <button disabled={busy}>Sign in</button>
        </form>
      ) : (
        <>
          <div className="toolbar">
            <button disabled={recordsLoading} onClick={() => void reload()}>
              {recordsLoading
                ? "Loading management records…"
                : "Reload records"}
            </button>
            <button
              onClick={() =>
                void signOut(auth).catch(() =>
                  setMessage("Sign-out failed. Retry."),
                )
              }
            >
              Sign out
            </button>
          </div>
          <section className="reports" aria-label="Driver reports">
            <h3>
              Driver reports{" "}
              <span className="count">{groups.filter(forwarded).length}</span>
            </h3>
            <p className="muted">
              A road appears here when {groups[0]?.threshold ?? 3} or more
              drivers report it. Check the road, then create a closure or
              dismiss the reports.
            </p>
            {groups.filter(forwarded).length === 0 && (
              <p>No roads have reached the report threshold.</p>
            )}
            {groups.filter(forwarded).map((g) => (
              <article key={g.id} className="report-group">
                <h4>
                  {g.road} · {g.count} reports
                </h4>
                <p>Sections: {g.sections.join("; ")}</p>
                <p className="muted">
                  First report {g.firstAt ? saudi(g.firstAt) : "—"} · Latest{" "}
                  {g.lastAt ? saudi(g.lastAt) : "—"}
                </p>
                <div className="toolbar">
                  <button
                    disabled={busy || !!pending}
                    onClick={() => {
                      setEditing(null);
                      setErrors({});
                      setFromGroup(g);
                      setForm({
                        ...blank,
                        road: g.road,
                        section: g.sections[g.sections.length - 1] ?? "",
                        reason: `Road reported closed by ${g.count} drivers`,
                        source: `Driver reports (${g.count}), checked by administrator`,
                      });
                      document.getElementById("closure-road")?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                    }}
                  >
                    Create closure from reports
                  </button>
                  <button
                    disabled={busy || !!pending}
                    onClick={async () => {
                      if (!window.confirm(`Dismiss reports for ${g.road}?`))
                        return;
                      try {
                        await resolveReportGroup(g.id, "Dismissed");
                        setMessage("Reports dismissed.");
                        await reload();
                      } catch {
                        setMessage(
                          "Could not dismiss reports. Reload and retry.",
                        );
                      }
                    }}
                  >
                    Dismiss
                  </button>
                </div>
              </article>
            ))}
            {groups.some((g) => g.status === "Open" && !forwarded(g)) && (
              <p className="muted">
                Below threshold:{" "}
                {groups
                  .filter((g) => g.status === "Open" && !forwarded(g))
                  .map((g) => `${g.road} (${g.count} of ${g.threshold})`)
                  .join(", ")}
              </p>
            )}
          </section>
          <fieldset disabled={busy || !!pending}>
            <legend>
              {editing
                ? `Edit ${editing.id} (version ${editing.version})`
                : fromGroup
                  ? `New closure from driver reports: ${fromGroup.road}`
                  : "Submit a closure"}
            </legend>
            {(Object.keys(blank) as (keyof Form)[]).map((k) => (
              <div key={k} className="form-field">
                <label htmlFor={`closure-${k}`}>{labels[k]}</label>
                <input
                  id={`closure-${k}`}
                  aria-describedby={
                    errors[k] ? `closure-error-${k}` : undefined
                  }
                  type={k === "lat" || k === "lng" ? "number" : "text"}
                  step="any"
                  value={form[k]}
                  aria-invalid={!!errors[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                />
                {errors[k] && (
                  <span id={`closure-error-${k}`} className="error">
                    {errors[k]}
                  </span>
                )}
              </div>
            ))}
            <button onClick={submit}>
              {editing ? "Save as Pending" : "Submit as Pending"}
            </button>
            {editing && (
              <button
                onClick={() => {
                  setEditing(null);
                  setForm(blank);
                  setErrors({});
                }}
              >
                Cancel edit
              </button>
            )}
            {fromGroup && (
              <button
                onClick={() => {
                  setFromGroup(null);
                  setForm(blank);
                  setErrors({});
                }}
              >
                Cancel closure from reports
              </button>
            )}
          </fieldset>
          <label>
            Rejection reason
            <input
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <div className="records">
            {records.length === 0 && !recordsLoading && (
              <p>No management records loaded.</p>
            )}
            {records.map((c) => (
              <article key={c.id}>
                <h3>
                  {c.road} · {c.status}
                  {c.deleted ? " · Deleted" : ""}
                </h3>
                <p>
                  ID: {c.id} · Version {c.version}
                </p>
                <p>
                  {c.section} — {c.reason}
                </p>
                <p>
                  Source: {c.source} · Point: {c.lat}, {c.lng}
                </p>
                <p>
                  {c.status === "Approved" && !c.deleted
                    ? "Active until an administrator closes or removes it"
                    : c.verifiedAt
                      ? `Reviewed ${saudi(c.verifiedAt)}`
                      : "Not yet reviewed"}
                </p>
                <details>
                  <summary>Protected management metadata</summary>
                  <pre>{JSON.stringify(c, null, 2)}</pre>
                </details>
                {!c.deleted && (
                  <div className="toolbar">
                    <button
                      disabled={busy || !!pending || c.status === "Closed"}
                      onClick={() => {
                        setEditing(c);
                        setErrors({});
                        setForm({
                          road: c.road,
                          section: c.section,
                          reason: c.reason,
                          source: c.source,
                          lat: String(c.lat),
                          lng: String(c.lng),
                        });
                        setFromGroup(null);
                      }}
                    >
                      Edit
                    </button>
                    {c.status === "Pending" && (
                      <>
                        <button
                          disabled={busy || !!pending}
                          onClick={() => action(c, "approve")}
                        >
                          Approve checked source
                        </button>
                        <button
                          disabled={busy || !!pending}
                          onClick={() => action(c, "reject")}
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {c.status === "Approved" && (
                      <button
                        disabled={busy || !!pending}
                        onClick={() => action(c, "close")}
                      >
                        Close
                      </button>
                    )}
                    <button
                      disabled={busy || !!pending}
                      onClick={() => action(c, "delete")}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}
      {signed && !admin && (
        <button onClick={() => void signOut(auth)}>Sign out</button>
      )}
      <p role="status">{message}</p>
      {pending && !busy && (
        <button onClick={() => void execute(pending)}>
          Retry same operation
        </button>
      )}
    </section>
  );
}
