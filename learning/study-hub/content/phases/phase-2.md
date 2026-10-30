---
number: 2
title: Prompting and structured output
weeks: 7-9
goal: Get reliable, typed output from a model and measure how often it is right.
---

## Prompt design

A prompt is an interface. Treat it like code: version it, test it, and keep it small and explicit.

- Use a system prompt for role and rules, and the user message for the task.
- Few-shot examples show the format you want better than a description does.
- Put untrusted input inside clear delimiters and tell the model to treat it as data.
- Ask for the answer format explicitly, and say what to do when information is missing.

### Resources
- course: [DeepLearning.AI short courses](https://www.deeplearning.ai/short-courses/)
- doc: [Anthropic prompt engineering overview](https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/overview)

### Checkpoint questions
1. Why are few-shot examples often more reliable than a long description?
2. How do you stop user text from being read as instructions?

## Structured output

Free text is hard to use in software. Ask for JSON that matches a schema, validate it, and retry with the validation error if it fails.

- Define the shape as a C# record and validate with DataAnnotations or FluentValidation.
- Treat a validation failure as a normal case, not an exception.
- Keep the retry count small and log every failure for later analysis.

### Checkpoint questions
1. What should happen when the model returns JSON that fails validation?
2. Why log failures even when a retry succeeds?

## Tool calling basics

Tool calling lets the model ask your code to run a function. The model returns a tool name and arguments; your code runs it and returns the result.

- Describe each tool with a name, a clear description, and a typed parameter schema.
- The model never runs code itself; your service is always the one that executes.
- Validate tool arguments exactly as you would validate user input.

### Checkpoint questions
1. Who actually executes a tool call, and why does that matter for security?

## Introduction to evals

An eval is a labelled dataset plus a scoring rule. Without one you cannot tell whether a prompt change helped.

- Start with 30 labelled examples and an accuracy check.
- Keep the dataset in the repo and run it from xUnit.
- Record the model and prompt version next to every score.

### Checkpoint questions
1. Why must the eval dataset be kept out of your few-shot examples?

## Project: support-ticket classifier {project}

Build an API that takes free-text support tickets and returns a typed result: category, priority and sentiment. Write 30 labelled cases in xUnit and report accuracy.

### Checkpoint questions
1. Where does the classifier fail most often, and what does that suggest about the prompt?
