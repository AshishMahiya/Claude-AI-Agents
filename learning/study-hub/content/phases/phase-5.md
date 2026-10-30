---
number: 5
title: Evals, observability and safety
weeks: 20-22
goal: Make quality, cost and safety measurable so changes can be shipped with confidence.
---

## Eval design

A good eval set is representative, labelled by a person, and kept separate from anything used to tune the prompt.

- Use deterministic checks wherever you can: schema validity, exact match, required citations.
- Use an LLM as judge only for qualities you cannot check mechanically, and calibrate it against human labels.
- Track results per prompt version and model version.

### Checkpoint questions
1. When is an LLM judge appropriate, and how do you know it is reliable?

## Regression testing in CI

Run the eval suite on every change to prompts, models or retrieval settings, and fail the build when a score drops below a threshold.

- Keep a fast subset for pull requests and the full set nightly.
- Store scores over time so you can see drift.

### Checkpoint questions
1. What threshold would you set, and how would you pick it?

## Tracing, cost and latency

You cannot manage what you cannot see. Record every model and tool call.

- Use OpenTelemetry spans for each model call and each tool call.
- Track tokens per request, p95 latency and cost per successful task.
- Alert on cost spikes, not just errors.

### Checkpoint questions
1. Which three numbers would you put on a single dashboard for an LLM feature?

## Security: prompt injection and data protection

Models follow instructions in any text they read, including documents and tool results.

- Separate trusted instructions from untrusted content and never grant a tool more access than the user has.
- Redact personal data before it reaches a model or a log.
- Test with a small red-team set of injection attempts.

### Resources
- doc: [OWASP Top 10 for LLM Applications](https://owasp.org/www-project-top-10-for-large-language-model-applications/)

### Checkpoint questions
1. How could a document in your RAG index attack your agent?

## Project: eval pipeline in CI {project}

Add an eval suite to your RAG and agent projects, run it in GitHub Actions, and fail the build when accuracy drops more than a set threshold.

### Checkpoint questions
1. What did the eval catch that manual testing missed?
