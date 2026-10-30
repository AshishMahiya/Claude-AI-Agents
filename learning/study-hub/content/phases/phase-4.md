---
number: 4
title: Agents and tool use
weeks: 15-19
goal: Build an agent that uses tools safely, with human approval for actions that change data.
---

## The agent loop

An agent is a loop: the model decides, a tool runs, the result goes back to the model, and this repeats until it is done or a limit is hit.

- Always set a maximum number of steps and a token budget.
- Log every step so you can replay a failed run.
- Most agent problems are really tool-design problems.

### Checkpoint questions
1. What stops an agent loop, and what happens if nothing does?

## Tool design

Tool design is API design, which you already know how to do well.

- Keep tools narrow, typed and idempotent where possible.
- Write descriptions for the model as carefully as you write public API docs.
- Default to read-only tools; make writes separate and explicit.

### Checkpoint questions
1. Why is a narrow tool safer and easier for a model to use than a broad one?

## Human approval and guardrails

Anything that changes data, spends money or contacts a person needs an approval step.

- Return a proposed action to the user and execute only after approval.
- Use allow-lists for tools and for the data each tool may touch.
- Treat tool outputs as untrusted: they can contain instructions planted by someone else.

### Resources
- doc: [OWASP Top 10 for LLM Applications](https://owasp.org/www-project-top-10-for-large-language-model-applications/)

### Checkpoint questions
1. What is indirect prompt injection, and which tool results are most at risk?

## Model Context Protocol

MCP is an open protocol for exposing tools and data to AI applications. You can wrap an existing .NET API as an MCP server.

- Expose a small set of tools first, and test them with a client.
- Reuse your existing auth and validation rather than rebuilding them.

### Resources
- doc: [Model Context Protocol](https://modelcontextprotocol.io/)

### Checkpoint questions
1. Which of your existing APIs would make a good first MCP server, and why?

## Frameworks: Semantic Kernel and Microsoft.Extensions.AI

Learn the raw loop first, then adopt a framework for the plumbing.

### Resources
- repo: [Semantic Kernel](https://github.com/microsoft/semantic-kernel)
- doc: [Microsoft.Extensions.AI overview](https://learn.microsoft.com/dotnet/ai/microsoft-extensions-ai)

### Checkpoint questions
1. What does a framework save you, and what does it hide?

## Project: orders agent with approval {project}

Build an agent for a ticketing or orders app with tools such as `search_orders`, `get_customer` and `draft_refund`, where the refund needs human approval. Expose the same tools through an MCP server.

### Checkpoint questions
1. Which failure did your step limit or approval step catch during testing?
