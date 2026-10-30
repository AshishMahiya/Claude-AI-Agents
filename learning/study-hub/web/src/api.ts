export const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:5080";

export type Status = "not_started" | "in_progress" | "done";
export type Kind = "topic" | "project" | "checkpoint" | "exercise";

export interface LessonSummary {
  slug: string;
  title: string;
  kind: Kind;
  order: number;
  status: Status;
}

export interface PhaseSummary {
  number: number;
  title: string;
  weekStart: number;
  weekEnd: number;
  goal: string;
  lessonCount: number;
  doneCount: number;
  percentComplete: number;
  lessons: LessonSummary[];
}

export interface Answer {
  answerText: string;
  confidence: number;
  updatedAt: string;
}

export interface Question {
  id: number;
  order: number;
  text: string;
  answer: Answer | null;
}

export interface Resource {
  type: string;
  title: string;
  url: string;
}

export interface LessonProgress {
  status: Status;
  notes: string;
  updatedAt: string | null;
}

export interface LessonDetail {
  slug: string;
  title: string;
  kind: Kind;
  order: number;
  bodyMarkdown: string;
  phaseNumber: number;
  phaseTitle: string;
  progress: LessonProgress;
  resources: Resource[];
  questions: Question[];
}

export interface Dashboard {
  totalLessons: number;
  doneLessons: number;
  inProgressLessons: number;
  percentComplete: number;
  currentWeek: number;
  totalWeeks: number;
  currentPhaseNumber: number | null;
  currentPhaseTitle: string | null;
  nextUp: { slug: string; title: string; phaseNumber: number; phaseTitle: string } | null;
  streakDays: number;
  hoursPerWeek: number;
  startDate: string;
}

export interface Settings {
  startDate: string;
  hoursPerWeek: number;
}

/**
 * fetch with a readable message when the server cannot be reached. The browser reports that as a
 * bare TypeError ("Failed to fetch"); aborts are DOMExceptions and pass through untouched.
 */
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, init);
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error("Could not reach the server. Check that the API is running and try again.");
    }
    throw err;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await apiFetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    let detail = text;
    try {
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed === "string") detail = parsed;
    } catch {
      // not JSON, keep the raw text
    }
    throw new Error(detail || `Request failed (HTTP ${response.status})`);
  }

  return (await response.json()) as T;
}

const put = <T>(path: string, body: unknown) =>
  request<T>(path, { method: "PUT", body: JSON.stringify(body) });

export const api = {
  phases: () => request<PhaseSummary[]>("/api/phases"),
  lesson: (slug: string) => request<LessonDetail>(`/api/lessons/${encodeURIComponent(slug)}`),
  dashboard: () => request<Dashboard>("/api/dashboard"),
  settings: () => request<Settings>("/api/settings"),
  saveSettings: (settings: Settings) => put<Settings>("/api/settings", settings),
  setStatus: (slug: string, status: Status) =>
    put<LessonProgress>(`/api/lessons/${encodeURIComponent(slug)}/progress`, { status }),
  saveNotes: (slug: string, notes: string) =>
    put<LessonProgress>(`/api/lessons/${encodeURIComponent(slug)}/progress`, { notes }),
  saveAnswer: (questionId: number, answerText: string, confidence: number) =>
    put<Answer>(`/api/questions/${questionId}/answer`, { answerText, confidence }),
};
