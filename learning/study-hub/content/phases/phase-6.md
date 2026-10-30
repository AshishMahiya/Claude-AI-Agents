---
number: 6
title: Production and AI user experience
weeks: 23-26
goal: Ship an AI feature that is fast to feel, safe to use and reliable under failure.
---

## Streaming UX in React

Model calls are slow, so the interface must feel responsive.

- Render partial output as it arrives and keep the scroll position sensible.
- Always provide a Stop button and handle aborted requests cleanly.
- Show progress for tool calls so the user knows what is happening.

### Checkpoint questions
1. What should the UI show when a stream fails halfway through?

## Citations and trust in the interface

Users trust answers they can verify.

- Link every claim to its source and show the snippet.
- Make "not covered by the material" a normal, visible answer.

### Checkpoint questions
1. How does showing sources change what users do with an answer?

## Reliability and rate limiting

Treat model providers like any other unreliable dependency.

- Use timeouts, retries with backoff and a fallback to a second model or provider.
- Apply per-user rate limits and quotas with the ASP.NET Core rate limiter.
- Cache repeated queries where the answer does not depend on the user.

### Checkpoint questions
1. Which failures should be retried and which should be reported straight away?

## Auth and per-user retrieval

In enterprise RAG, a user must only see documents they are allowed to see, so filter retrieval by permission before the model sees anything.

- Reuse your existing identity provider, such as Entra ID.
- Store access rules with each document or chunk.

### Checkpoint questions
1. Where would a permission bug leak data: retrieval, prompt or response?

## Deployment

- Containerise the API and web app and keep secrets in a vault, not in files.
- Add cost alerts on the model provider account.
- Deploy to the platform you already know, such as Azure Container Apps or App Service.

## Project: harden the RAG app {project}

Add auth, per-user document access, streaming with cancel, rate limits and a deployed environment to the Phase 3 app.

### Checkpoint questions
1. What did you have to change to make the app safe for more than one user?
