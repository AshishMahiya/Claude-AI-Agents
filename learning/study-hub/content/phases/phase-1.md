---
number: 1
title: LLM fundamentals and first integration
weeks: 4-6
goal: Call an LLM from a .NET API, stream the reply, and render it in React.
---

## How LLMs work, at a conceptual level

A large language model predicts the next token given the tokens so far. Everything else, chat, tools, agents, is built on that loop.

- Tokens are subword pieces of text; models read and write tokens, not characters or words.
- The context window is the maximum number of tokens the model can consider at once.
- Temperature and top-p control how random the next-token choice is.
- Hallucinations happen because the model produces plausible text, not verified facts.
- Embeddings turn text into vectors so that similar meanings are close together.

### Resources
- video: [Intro to Large Language Models (Andrej Karpathy)](https://www.youtube.com/watch?v=zjkBMFhNj_g)
- video: [Neural Networks: Zero to Hero (Andrej Karpathy)](https://karpathy.ai/zero-to-hero.html)

### Checkpoint questions
1. What is a token, and why does a long conversation cost more on every turn?
2. Why can a model sound confident and still be wrong?

## Chat APIs and streaming

A chat request is a list of messages with roles: system, user and assistant. The model has no memory between requests, so the client sends the whole history each time.

- `stream: true` returns the reply as server-sent events instead of one response.
- In ASP.NET Core you can forward chunks with `IAsyncEnumerable` and flush each one.
- In React you read the response body with a `ReadableStream` reader and append text as it arrives.
- Put the provider behind an interface so you can develop with a fake client and no API key.

### Resources
- doc: [Anthropic API documentation](https://docs.anthropic.com/)
- doc: [Microsoft.Extensions.AI overview](https://learn.microsoft.com/dotnet/ai/microsoft-extensions-ai)
- repo: [Generative AI for Beginners (.NET)](https://github.com/microsoft/Generative-AI-for-beginners-dotnet)

### Checkpoint questions
1. Why does the chat history have to be sent with every request? Where is the model's memory?
2. What does streaming change for the client and for the server?

## Tokens, cost and usage

Cost is driven by input tokens plus output tokens, and the input grows as the conversation grows.

- Read the `usage` block in every response and log it from day one.
- Cap the history you send, for example the last 10 messages.
- Compare a rough estimate (characters divided by four) with the real count to see how far off it is.

### Checkpoint questions
1. Which tokens in the `usage` block are input and which are output?
2. How would you cap the cost of a long chat?

## Project: streaming chat in .NET and React {project}

Build a `POST /chat` endpoint that streams a model reply, and a React page that renders it token by token. The repo already contains a scaffold in `learning/phase-1-llm-fundamentals`.

- Provider interface plus a fake provider and a real one, chosen by configuration.
- Separate ports for the API and the web app, with CORS allowing the web origin.
- A Stop button that aborts the request.

### Checkpoint questions
1. Why does the API depend on an `ILlmClient` interface instead of calling the provider directly?
2. What breaks if the API does not flush after each chunk?
