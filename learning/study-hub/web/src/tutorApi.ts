import { apiFetch } from "./api";

export interface Citation {
  slug: string;
  title: string;
}

export interface Turn {
  role: "user" | "assistant";
  content: string;
}

interface Handlers {
  onCitations: (citations: Citation[]) => void;
  onText: (text: string) => void;
}

/**
 * POSTs the conversation to the tutor and reports each server-sent event as it arrives.
 * Frames look like "event: citations\ndata: [...]" and are separated by a blank line;
 * a frame with no event name carries a text chunk.
 */
export async function streamTutor(turns: Turn[], handlers: Handlers, signal: AbortSignal): Promise<void> {
  const response = await apiFetch("/api/tutor/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: turns }),
    signal,
  });

  if (!response.ok || !response.body) {
    throw new Error(`The tutor request failed (HTTP ${response.status}).`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      boundary = buffer.indexOf("\n\n");

      handleFrame(frame, handlers);
    }
  }
}

function handleFrame(frame: string, handlers: Handlers) {
  const lines = frame.split("\n");
  const name = lines.find((l) => l.startsWith("event: "))?.slice("event: ".length) ?? "message";
  const data = lines.find((l) => l.startsWith("data: "))?.slice("data: ".length);
  if (data === undefined) return;

  const parsed: unknown = JSON.parse(data);

  switch (name) {
    case "citations":
      handlers.onCitations(parsed as Citation[]);
      break;
    case "error":
      throw new Error((parsed as { message?: string }).message ?? "The tutor ran into a problem.");
    case "message": {
      const text = (parsed as { text?: string }).text;
      if (text) handlers.onText(text);
      break;
    }
    // "done" needs no handling; the stream simply ends.
  }
}
