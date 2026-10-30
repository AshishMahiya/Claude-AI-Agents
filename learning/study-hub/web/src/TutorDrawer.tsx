import { FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Markdown } from "./components";
import { streamTutor, type Citation, type Turn } from "./tutorApi";

interface Message extends Turn {
  sources?: Citation[];
  error?: string;
}

const SUGGESTIONS = [
  "What is a token and why does cost grow?",
  "How do I defend against prompt injection?",
  "Which video should I watch to understand LLMs?",
];

export function TutorDrawer() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages]);

  function updateLast(change: (message: Message) => Message) {
    setMessages((current) => {
      if (current.length === 0) return current;
      const updated = [...current];
      updated[updated.length - 1] = change(updated[updated.length - 1]);
      return updated;
    });
  }

  async function ask(question: string) {
    const text = question.trim();
    if (!text || streaming) return;

    // Only turns with content go to the server; an earlier failed or stopped reply may be empty.
    const history: Turn[] = [...messages, { role: "user" as const, content: text }]
      .filter((m) => m.content.trim().length > 0)
      .map(({ role, content }) => ({ role, content }));

    setMessages((current) => [...current, { role: "user", content: text }, { role: "assistant", content: "" }]);
    setInput("");
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamTutor(
        history,
        {
          onCitations: (sources) => updateLast((m) => ({ ...m, sources })),
          onText: (chunk) => updateLast((m) => ({ ...m, content: m.content + chunk })),
        },
        controller.signal,
      );
    } catch (err) {
      if (!controller.signal.aborted) {
        updateLast((m) => ({ ...m, error: err instanceof Error ? err.message : "Something went wrong." }));
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(input);
  }

  if (!open) {
    return (
      <button type="button" className="tutor-fab" onClick={() => setOpen(true)} aria-haspopup="dialog">
        Ask the tutor
      </button>
    );
  }

  return (
    <aside className="tutor-panel" role="dialog" aria-label="AI tutor">
      <header className="tutor-header">
        <strong>AI tutor</strong>
        <span className="tutor-actions">
          {messages.length > 0 && (
            <button type="button" className="secondary" onClick={() => setMessages([])} disabled={streaming}>
              Clear
            </button>
          )}
          <button type="button" className="secondary" onClick={() => setOpen(false)} aria-label="Close the tutor">
            Close
          </button>
        </span>
      </header>

      <div className="tutor-messages" ref={listRef} aria-live="polite">
        {messages.length === 0 && (
          <div className="tutor-empty">
            <p className="muted">
              Ask about anything in the roadmap. Answers come from the lesson text, so check the linked lessons before
              relying on them.
            </p>
            <div className="suggestions">
              {SUGGESTIONS.map((suggestion) => (
                <button key={suggestion} type="button" className="secondary" onClick={() => void ask(suggestion)}>
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) => (
          <div key={index} className={`bubble ${message.role}`}>
            <span className="role">{message.role === "user" ? "You" : "Tutor"}</span>

            {message.role === "user" ? (
              <p>{message.content}</p>
            ) : (
              <div className="prose">
                {message.content ? (
                  <Markdown>{message.content}</Markdown>
                ) : (
                  !message.error && <p className="muted">{streaming && index === messages.length - 1 ? "Thinking…" : "(stopped)"}</p>
                )}
              </div>
            )}

            {message.error && (
              <p className="msg-error" role="alert">
                {message.error}
              </p>
            )}

            {message.sources && message.sources.length > 0 && (
              <p className="sources">
                Related lessons:{" "}
                {message.sources.map((source, i) => (
                  <span key={source.slug}>
                    {i > 0 && ", "}
                    <Link to={`/lessons/${source.slug}`}>{source.title}</Link>
                  </span>
                ))}
              </p>
            )}
          </div>
        ))}
      </div>

      <form className="tutor-form" onSubmit={submit}>
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question"
          aria-label="Question for the tutor"
          maxLength={2000}
          disabled={streaming}
        />
        {streaming ? (
          <button type="button" onClick={() => abortRef.current?.abort()}>
            Stop
          </button>
        ) : (
          <button type="submit" disabled={!input.trim()}>
            Send
          </button>
        )}
      </form>
    </aside>
  );
}
