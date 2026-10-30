import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Link, useParams } from "react-router-dom";
import { api, type Question, type Status } from "../api";
import { Card, ErrorMessage, KindBadge, Loading, STATUS_LABEL, safeUrl } from "../components";
import { useAsync } from "../hooks";

const STATUSES: Status[] = ["not_started", "in_progress", "done"];

export function Lesson() {
  const { slug = "" } = useParams();
  const { data: lesson, error, reload } = useAsync(() => api.lesson(slug), [slug]);
  const [actionError, setActionError] = useState<string | null>(null);

  if (error) return <ErrorMessage message={error} onRetry={reload} />;
  if (!lesson) return <Loading />;

  async function changeStatus(status: Status) {
    setActionError(null);
    try {
      await api.setStatus(slug, status);
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not save the status.");
    }
  }

  return (
    <>
      <p className="crumbs">
        <Link to="/roadmap">Roadmap</Link> / Phase {lesson.phaseNumber}: {lesson.phaseTitle}
      </p>

      <div className="lesson-head">
        <h1>{lesson.title}</h1>
        <KindBadge kind={lesson.kind} />
      </div>

      <div className="segmented" role="group" aria-label="Lesson status">
        {STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={lesson.progress.status === status}
            className={lesson.progress.status === status ? "active" : ""}
            onClick={() => changeStatus(status)}
          >
            {STATUS_LABEL[status]}
          </button>
        ))}
      </div>
      {actionError && <ErrorMessage message={actionError} />}

      <Card>
        <div className="prose">
          <ReactMarkdown
            components={{
              a: ({ href, children }) => {
                const safe = href ? safeUrl(href) : null;
                return safe ? (
                  <a href={safe} target="_blank" rel="noopener noreferrer">
                    {children}
                  </a>
                ) : (
                  <span>{children}</span>
                );
              },
            }}
          >
            {lesson.bodyMarkdown}
          </ReactMarkdown>
        </div>
      </Card>

      {lesson.resources.length > 0 && (
        <Card title="Resources">
          <ul className="resources">
            {lesson.resources.map((resource) => {
              const url = safeUrl(resource.url);
              return (
                <li key={resource.url}>
                  <span className="badge">{resource.type}</span>
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      {resource.title}
                    </a>
                  ) : (
                    resource.title
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {lesson.questions.length > 0 && (
        <Card title="Checkpoint questions">
          {lesson.questions.map((question) => (
            <QuestionEditor key={question.id} question={question} />
          ))}
        </Card>
      )}

      <Card title="Notes">
        <NotesEditor slug={lesson.slug} initial={lesson.progress.notes} />
      </Card>
    </>
  );
}

function QuestionEditor({ question }: { question: Question }) {
  const [text, setText] = useState(question.answer?.answerText ?? "");
  const [confidence, setConfidence] = useState(question.answer?.confidence ?? 3);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function save() {
    setMessage(null);
    try {
      await api.saveAnswer(question.id, text, confidence);
      setFailed(false);
      setMessage("Saved");
    } catch (err) {
      setFailed(true);
      setMessage(err instanceof Error ? err.message : "Could not save.");
    }
  }

  return (
    <div className="question">
      <p className="question-text">
        {question.order}. {question.text}
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        placeholder="Answer in your own words"
        aria-label={`Answer to question ${question.order}`}
      />
      <div className="row">
        <label>
          Confidence
          <select value={confidence} onChange={(e) => setConfidence(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={save} disabled={!text.trim()}>
          Save answer
        </button>
        {message && <span className={failed ? "msg-error" : "msg-ok"}>{message}</span>}
      </div>
    </div>
  );
}

function NotesEditor({ slug, initial }: { slug: string; initial: string }) {
  const [notes, setNotes] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  // Switching lessons reuses this component, so reset the draft to the new lesson's notes.
  useEffect(() => {
    setNotes(initial);
    setMessage(null);
  }, [slug, initial]);

  async function save() {
    setMessage(null);
    try {
      await api.saveNotes(slug, notes);
      setFailed(false);
      setMessage("Saved");
    } catch (err) {
      setFailed(true);
      setMessage(err instanceof Error ? err.message : "Could not save.");
    }
  }

  return (
    <>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={5}
        placeholder="Your notes for this lesson"
        aria-label="Lesson notes"
      />
      <div className="row">
        <button type="button" onClick={save}>
          Save notes
        </button>
        {message && <span className={failed ? "msg-error" : "msg-ok"}>{message}</span>}
      </div>
    </>
  );
}
