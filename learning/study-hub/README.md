# GenAI Study Hub

A study tracker with an AI tutor for the 38-week "become a generative AI developer" roadmap.

- **Roadmap**: 9 phases, 46 lessons, with resources and checkpoint questions.
- **Progress**: mark lessons done, answer checkpoint questions with a confidence rating, keep notes,
  and see your current week, next lesson and study streak.
- **AI tutor**: ask questions in a drawer on any page. Answers are drawn from the lesson text, with
  links to the related lessons.

Single user, no sign-in. Progress is kept in a local SQLite file.

## Layout

```
content/phases/*.md      The roadmap text. This is the source of truth; edit it to change the course.
api/StudyHub.Api/        ASP.NET Core minimal API (.NET 10), EF Core + SQLite
api/StudyHub.Api.Tests/  xUnit tests
web/                     React + TypeScript + Vite
```

## Run it

You need the .NET 10 SDK and Node.js 20 or newer. Use two terminals.

```bash
cd api/StudyHub.Api
dotnet run --urls http://localhost:5080
```

```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173. The API listens on port 5080 and the web app on 5173; the API allows
that web origin. To point the web app at a different API address, set `VITE_API_URL`.

The database is `studyhub.db`, created in the folder you start the API from. Delete it to reset all
progress.

## The tutor

Out of the box the tutor uses a **fake provider**: it streams a canned reply and needs no key. The
retrieval and the "related lessons" links are real, but the reply text is not an answer. To get real
answers, set these environment variables before starting the API:

```bash
export Llm__Provider=Anthropic
export Llm__Anthropic__ApiKey=your-key        # never commit this
export Llm__Anthropic__Model=<model-id>       # pick one from Anthropic's model list
```

### How it answers

1. Lessons (body, resources and checkpoint questions) are split into chunks and indexed with SQLite
   FTS5 (BM25 ranking, Porter stemming). The index is rebuilt from the lessons on every startup.
2. Your question is reduced to its content words. A chunk must contain a minimum share of them
   (one third, rounded up), so a single incidental word does not count as a match.
3. If no chunk qualifies, the API replies "the roadmap material doesn't cover that" itself and
   **makes no model call**.
4. Otherwise the best chunks go to the model inside `<excerpt>` tags, with instructions to answer
   only from them, to say so when they do not contain the answer, and to treat them as reference text
   rather than instructions.

### Limits to know about

- Retrieval is keyword-based, so it will miss a question that shares no words with the lesson
  (synonyms, paraphrase). Embeddings are the natural next step; see roadmap Phase 3.
- "Related lessons" are the lessons that were retrieved, not proof the model used them. Check the
  lesson before relying on an answer.
- The fake provider ignores the excerpts entirely.

## Edit the course

Each `content/phases/phase-N.md` file looks like this:

```markdown
---
number: 1
title: LLM fundamentals and first integration
weeks: 4-6
goal: One sentence on what the phase achieves.
---

## Lesson title {topic}

Lesson text in markdown.

### Resources
- doc: [Link text](https://example.com)

### Checkpoint questions
1. A question to answer in your own words.
```

- A `##` heading starts a lesson. The optional `{kind}` is `topic` (default), `project`, `checkpoint`
  or `exercise`.
- Resource types: `course`, `doc`, `video`, `book`, `repo`, `dataset`, `tool`.
- The parser is strict about the Resources and Checkpoint questions sections, so a typo fails at
  startup with the file and line number instead of silently dropping content.
- Lessons are matched by slug (phase number plus title). Renaming a lesson creates a new one and
  removes the old one, **including its progress and notes**. Rewording a checkpoint question keeps its
  saved answer.
- Phase weeks must run in order without gaps (`1-3`, `4-6`, ...). A test checks this.

## API

| Endpoint | Purpose |
|---|---|
| `GET /health` | Liveness check |
| `GET /api/phases`, `GET /api/phases/{number}` | Roadmap with per-lesson status and per-phase progress |
| `GET /api/lessons/{slug}` | Lesson text, resources, questions with saved answers, progress and notes |
| `PUT /api/lessons/{slug}/progress` | Set `status` (`not_started`, `in_progress`, `done`) and/or `notes` |
| `PUT /api/questions/{id}/answer` | Save an answer text and a `confidence` from 1 to 5 |
| `GET /api/dashboard` | Percent complete, current week and phase, next lesson, streak |
| `GET`/`PUT /api/settings` | Plan start date and weekly hours |
| `POST /api/tutor/chat` | Server-sent events: `citations`, then text chunks, then `done` (or `error`) |

## Test it

```bash
cd api && dotnet test StudyHub.Api.Tests/StudyHub.Api.Tests.csproj
cd web && npm run build
```

The tests cover the content parser, seeding (idempotency and what survives a re-seed), the dashboard
calculations, the HTTP API against a throwaway database, the tutor's retrieval and prompt, and the
provider client against a stubbed HTTP handler. A separate group of tests checks the real roadmap
files: phases are numbered and ordered, slugs are unique, links use https.

CI runs both commands on every pull request (`study-hub` job in `.github/workflows/ci.yml`).

## Design notes and known gaps

- The schema is created with `EnsureCreated`, not migrations, because it is small and content-driven.
  Switch to migrations before changing the schema of a database you want to keep.
- `Llm/` is copied from `learning/phase-1-llm-fundamentals`, with a per-request system prompt added.
  The two copies will drift; extract a shared project if a third consumer appears.
- There is no sign-in, so do not expose the API beyond your own machine as it stands.
- Deployment is out of scope for now.
