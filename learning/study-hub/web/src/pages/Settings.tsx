import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";
import { Card, ErrorMessage, Loading } from "../components";
import { useAsync } from "../hooks";

export function Settings() {
  const { data, error, reload } = useAsync(() => api.settings(), []);
  const [startDate, setStartDate] = useState("");
  const [hours, setHours] = useState("9");
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!data) return;
    setStartDate(data.startDate);
    setHours(String(data.hoursPerWeek));
  }, [data]);

  if (error) return <ErrorMessage message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  async function save(event: FormEvent) {
    event.preventDefault();
    setMessage(null);

    try {
      await api.saveSettings({ startDate, hoursPerWeek: Number(hours) });
      setFailed(false);
      setMessage("Saved");
      reload();
    } catch (err) {
      setFailed(true);
      setMessage(err instanceof Error ? err.message : "Could not save.");
    }
  }

  return (
    <>
      <h1>Settings</h1>
      <Card title="Study plan">
        <form className="form" onSubmit={save}>
          <label>
            Start date
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </label>
          <label>
            Hours per week
            <input
              type="number"
              min={1}
              max={80}
              step={0.5}
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              required
            />
          </label>
          <div className="row">
            <button type="submit">Save settings</button>
            {message && <span className={failed ? "msg-error" : "msg-ok"}>{message}</span>}
          </div>
        </form>
        <p className="muted">The start date sets which week of the 38-week plan you are in.</p>
      </Card>
    </>
  );
}
