import { FormEvent, useRef, useState } from "react";
import { ChatMessage, streamChat } from "./chatApi";

export function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  function appendToLastAssistant(text: string) {
    setMessages((current) => {
      const updated = [...current];
      const last = updated[updated.length - 1];
      if (last?.role === "assistant") {
        updated[updated.length - 1] = { ...last, content: last.content + text };
      }
      return updated;
    });
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || isStreaming) return;

    const history: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setError(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamChat(history, appendToLastAssistant, controller.signal);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  }

  return (
    <main className="chat">
      <header>
        <h1>LLM Chat</h1>
        <p className="subtitle">Phase 1: streaming chat from your .NET API</p>
      </header>

      <section className="messages" aria-live="polite">
        {messages.length === 0 && <p className="empty">Ask something to start.</p>}
        {messages.map((message, index) => (
          <div key={index} className={`bubble ${message.role}`}>
            <span className="role">{message.role === "user" ? "You" : "Assistant"}</span>
            <p>{message.content || (isStreaming && index === messages.length - 1 ? "…" : "")}</p>
          </div>
        ))}
      </section>

      {error && <p className="error" role="alert">{error}</p>}

      <form className="composer" onSubmit={send}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a message"
          aria-label="Message"
          disabled={isStreaming}
        />
        {isStreaming ? (
          <button type="button" onClick={() => abortRef.current?.abort()}>
            Stop
          </button>
        ) : (
          <button type="submit" disabled={!input.trim()}>
            Send
          </button>
        )}
      </form>
    </main>
  );
}
