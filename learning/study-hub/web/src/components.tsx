import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import type { Kind, Status } from "./api";

export const STATUS_LABEL: Record<Status, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  done: "Done",
};

const KIND_LABEL: Record<Kind, string> = {
  topic: "Topic",
  project: "Project",
  checkpoint: "Checkpoint",
  exercise: "Exercise",
};

export function ProgressRing({ percent, label }: { percent: number; label: string }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.min(Math.max(percent, 0), 100) / 100);

  return (
    <svg className="ring" viewBox="0 0 140 140" role="img" aria-label={`${percent}% ${label}`}>
      <circle className="ring-track" cx="70" cy="70" r={radius} />
      <circle
        className="ring-value"
        cx="70"
        cy="70"
        r={radius}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 70 70)"
      />
      <text className="ring-percent" x="70" y="68" textAnchor="middle">
        {Math.round(percent)}%
      </text>
      <text className="ring-label" x="70" y="88" textAnchor="middle">
        {label}
      </text>
    </svg>
  );
}

export function ProgressBar({ percent }: { percent: number }) {
  return (
    <div className="bar" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
      <div className="bar-fill" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function StatusDot({ status }: { status: Status }) {
  return <span className={`dot dot-${status}`} title={STATUS_LABEL[status]} aria-label={STATUS_LABEL[status]} />;
}

export function KindBadge({ kind }: { kind: Kind }) {
  return <span className={`badge badge-${kind}`}>{KIND_LABEL[kind]}</span>;
}

export function Loading() {
  return <p className="muted">Loading…</p>;
}

export function ErrorMessage({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="secondary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="card">
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}

/** Renders markdown as React elements (no raw HTML) and links only to http(s) addresses. */
export function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown
      components={{
        a: ({ href, children: label }) => {
          const safe = href ? safeUrl(href) : null;
          return safe ? (
            <a href={safe} target="_blank" rel="noopener noreferrer">
              {label}
            </a>
          ) : (
            <span>{label}</span>
          );
        },
      }}
    >
      {children}
    </ReactMarkdown>
  );
}

/** Only http(s) links are rendered as links. Anything else is shown as plain text. */
export function safeUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}
