export type Role = "user" | "assistant";

export interface ChatMessage {
  role: Role;
  content: string;
}

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5080";

/**
 * POSTs the conversation to /chat and calls onText for each streamed chunk.
 * The server sends server-sent events: "data: {\"text\":\"...\"}" blocks separated by a blank line.
 */
export async function streamChat(
  messages: ChatMessage[],
  onText: (text: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch(`${API_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
    signal,
  });

  if (!response.ok || !response.body) {
    throw new Error(`Chat request failed: HTTP ${response.status}`);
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
      const event = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      boundary = buffer.indexOf("\n\n");

      const dataLine = event.split("\n").find((line) => line.startsWith("data: "));
      if (!dataLine) continue;

      const parsed = JSON.parse(dataLine.slice("data: ".length)) as { text?: string };
      if (parsed.text) onText(parsed.text);
    }
  }
}
