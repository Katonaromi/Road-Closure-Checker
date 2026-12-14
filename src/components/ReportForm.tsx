import { useState } from "react";
import { checkReport, type ReportInput } from "../domain/reports";
import { sendReport } from "../services/reports";
const blank: ReportInput = { road: "", section: "", note: "" };
const labels = {
  road: "Road name",
  section: "Section / direction",
  note: "Note (optional)",
};
/** Drivers report a road they found closed. No account or location is sent. */
export function ReportForm() {
  const [open, setOpen] = useState(false),
    [form, setForm] = useState(blank),
    [errors, setErrors] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function submit() {
    const e = checkReport(form);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setMessage("Sending report…");
    try {
      const r = await sendReport(form);
      setForm(blank);
      setMessage(
        r.forwarded
          ? `Thank you. This road now has ${r.count} reports and has been sent to the administrators for review.`
          : `Thank you. This road has ${r.count} of ${r.threshold} reports. When ${r.threshold} drivers report it, it is sent to the administrators.`,
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Report not sent.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="report" aria-label="Report a closed road">
      <h2>Found a closed road?</h2>
      <p>
        Tell us about it. Reports are anonymous: no account and no location are
        sent. An administrator checks the road before any closure is published.
      </p>
      {!open ? (
        <button onClick={() => setOpen(true)}>Report a closed road</button>
      ) : (
        <fieldset disabled={busy}>
          <legend>Report a closed road</legend>
          {(Object.keys(blank) as (keyof ReportInput)[]).map((k) => (
            <div key={k} className="form-field">
              <label htmlFor={`report-${k}`}>{labels[k]}</label>
              <input
                id={`report-${k}`}
                value={form[k]}
                aria-invalid={!!errors[k]}
                aria-describedby={errors[k] ? `report-error-${k}` : undefined}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
              />
              {errors[k] && (
                <span id={`report-error-${k}`} className="error">
                  {errors[k]}
                </span>
              )}
            </div>
          ))}
          <button onClick={() => void submit()}>Send report</button>
          <button
            onClick={() => {
              setOpen(false);
              setErrors({});
            }}
          >
            Cancel
          </button>
        </fieldset>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
