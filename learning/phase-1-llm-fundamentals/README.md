# Phase 1: LLM fundamentals and first integration

Part of the [generative AI developer roadmap](../). Weeks 4 to 6.

**Goal:** Call an LLM from a .NET API, stream the reply, and render it in React.

## What's in this folder

| Path | What it is |
|---|---|
| `api/LlmChat.Api/` | ASP.NET Core minimal API (.NET 10). `POST /chat` streams replies as server-sent events. |
| `api/LlmChat.Api/Llm/` | `ILlmClient` interface, a `FakeLlmClient` for offline work, and `AnthropicLlmClient` for the real API. |
| `web/` | React + TypeScript + Vite chat page that reads the stream token by token. |
| `scripts/first_call.py` | Calls the API directly with `httpx` and prints the raw usage numbers. |

The API depends only on `ILlmClient`. The provider is picked in configuration, so you can develop without an API key and switch to a real model later.

## Prerequisites

- .NET 10 SDK
- Node.js 20 or newer
- Python 3.11 or newer, and [`uv`](https://docs.astral.sh/uv/)
- An Anthropic API key, optional. The fake provider works without one.

## Run it

Use three terminals.

**1. API (fake provider, no key needed)**

```bash
cd api/LlmChat.Api
dotnet run --urls http://localhost:5080
```

Check it: `curl http://localhost:5080/health` should return `{"status":"ok"}`.

**2. Web**

```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173, send a message, and watch the reply stream in.

**3. Python script (optional, needs a key)**

```bash
cd scripts
export ANTHROPIC_API_KEY=your-key          # never commit this
export ANTHROPIC_MODEL=<model-id>          # pick one from Anthropic's model list
uv run python first_call.py "Explain tokens in one paragraph"
```

### Switch the API to the real model

Set the key and model as environment variables. Configuration binds `Llm__Anthropic__ApiKey` and `Llm__Anthropic__Model` to the settings, so the key never goes into a file.

```bash
export Llm__Provider=Anthropic
export Llm__Anthropic__ApiKey=your-key
export Llm__Anthropic__Model=<model-id>
dotnet run --urls http://localhost:5080
```

## Build checks

```bash
cd web && npm run build          # type-checks and bundles the React app
cd api/LlmChat.Api && dotnet build
cd scripts && uv run python -m py_compile first_call.py
```

## Milestone

Your .NET endpoint streams a real model reply into your React page.

## Checkpoint questions

Answer these in your own words before moving to Phase 2:

1. What is a token, and why does a long conversation cost more on every turn?
2. What does `stream: true` change for the client and for the server?
3. Why does the chat history have to be sent with every request? Where is the model's memory?
4. Look at the `usage` numbers from `first_call.py`. Which tokens are input, and which are output?
5. Why does `AnthropicLlmClient` depend on `ILlmClient` instead of being called directly from `Program.cs`?

## Exercises

- Add a `temperature` option to `LlmOptions` and pass it through to the API. Run the same prompt at 0 and at 1 and compare.
- Add a "Clear chat" button in React and confirm the history resets on the server side as well.
- Cap the history sent to the model at the last 10 messages. Measure the input tokens before and after.
- In `first_call.py`, print an estimate of tokens using `len(text) / 4` and compare it with the real count. Note how far off it is and for which kinds of text.

## Notes on the .NET project

The API has **not been compiled yet**. The environment this scaffold was created in has no .NET SDK, and its network policy blocked the download. The web app and Python script were built and checked. Run `dotnet build` in `api/LlmChat.Api` first, and fix any compile errors before relying on it. Add a solution file later if you want one (`dotnet new sln` and `dotnet sln add`). Add tests in a separate project in Phase 2, when you start the eval harness.
