---
number: 0
title: Python for .NET developers
weeks: 1-3
goal: Read and write enough Python to follow AI tutorials, run notebooks, and call HTTP APIs.
---

## Python syntax mapped to C#

Most AI tutorials, libraries and research code are written in Python, so you need a working knowledge even if your production services stay in .NET.

- Lists, dicts, tuples and comprehensions replace arrays, `Dictionary<K,V>` and LINQ for simple cases.
- Indentation is the block structure; there are no braces or semicolons.
- Type hints are optional and checked by tools, not by the runtime.
- `pydantic` models play the role of DTOs with validation.
- `async`/`await` exists, but most scripts are plain synchronous code.

### Resources
- doc: [Official Python tutorial](https://docs.python.org/3/tutorial/)
- doc: [Pydantic documentation](https://docs.pydantic.dev/)

### Checkpoint questions
1. How would you express a LINQ `Select` + `Where` in Python?
2. What does a `pydantic` model give you that a plain dict does not?

## Tooling: uv and virtual environments

Use `uv` to create environments and run scripts. Each project gets its own isolated environment, like a per-project NuGet restore.

- `uv init`, `uv add httpx`, `uv run python script.py`.
- Keep dependencies in `pyproject.toml` and commit the lock file.
- Never commit API keys; read them from environment variables.

### Resources
- tool: [uv documentation](https://docs.astral.sh/uv/)

## Data and HTTP in Python

Call an HTTP API with `httpx`, parse JSON, handle errors, and read the response body as a stream.

- Check `response.status_code` before parsing.
- Use timeouts on every request.
- Print raw responses while learning; they teach you the real API shape.

### Resources
- doc: [HTTPX documentation](https://www.python-httpx.org/)

## Exercise: port a small .NET utility to Python {exercise}

Re-implement a small utility you already wrote in C#, for example a CSV importer or a log summariser, in Python. Compare line counts, error handling and how you test it.

### Checkpoint questions
1. What was easier in Python, and what did you miss from C#?
2. How did you manage dependencies and secrets for the script?
