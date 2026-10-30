---
number: 8
title: Build a basic chat LLM
weeks: 31-38
goal: Run the whole pipeline once, tokenizer to served chat model, at small scale.
---

## Set expectations

Frontier chat models need trillions of tokens, thousands of GPUs and large-scale human feedback and safety work. A small model will not match them. The goal is to understand every stage by doing it.

- Track A: build and train a small GPT from scratch (about 10M to 50M parameters).
- Track B: fine-tune a small open-weights model for chat with LoRA.

### Checkpoint questions
1. Why will your model be much weaker than a commercial one, and which stage matters most for that gap?

## Tokenizer

Byte-pair encoding turns text into subword tokens.

- Train a 4,000 to 8,000 token vocabulary on your corpus.
- Test round-trips on code, Unicode and unusual whitespace.

### Resources
- doc: [Hugging Face LLM course](https://huggingface.co/learn/llm-course)

### Checkpoint questions
1. Why do subword tokens work better than characters or whole words?

## Transformer from scratch

Implement embeddings, causal self-attention, feed-forward blocks, layer normalisation and residual connections, then the training loop.

- Learning-rate warmup and decay, AdamW and gradient clipping.
- Sampling with temperature, top-k and top-p.

### Resources
- video: [Let's build GPT (Andrej Karpathy)](https://www.youtube.com/watch?v=kCc8FmEb1nY)
- repo: [nanoGPT](https://github.com/karpathy/nanoGPT)
- repo: [LLMs from scratch (Sebastian Raschka)](https://github.com/rasbt/LLMs-from-scratch)

### Checkpoint questions
1. What does the causal mask do, and what would happen without it?

## Pretraining

Train on a small, clean corpus and watch validation loss.

- TinyStories trains quickly on one GPU.
- Save checkpoints and keep the loss curve; it is a core piece of evidence.

### Resources
- dataset: [TinyStories](https://huggingface.co/datasets/roneneldan/TinyStories)

### Checkpoint questions
1. What does the gap between training and validation loss tell you?

## Chat fine-tuning (SFT)

A pretrained model only continues text. Chat behaviour comes from supervised fine-tuning on instruction and response pairs.

- Define a chat template with special tokens for system, user and assistant turns.
- Compute loss only on assistant tokens.
- Check each dataset's licence before publishing a model trained on it.

### Resources
- repo: [TRL](https://github.com/huggingface/trl)
- repo: [PEFT](https://github.com/huggingface/peft)
- dataset: [OpenAssistant oasst1](https://huggingface.co/datasets/OpenAssistant/oasst1)
- dataset: [Dolly 15k](https://huggingface.co/datasets/databricks/databricks-dolly-15k)

### Checkpoint questions
1. Why mask the prompt tokens when computing the fine-tuning loss?

## Evaluation and preference tuning

Compare the base and fine-tuned model on a fixed prompt set, and against a commercial API. Optionally try DPO for a simple form of preference tuning.

### Checkpoint questions
1. How do you know the fine-tuned model is better and not just different?

## Serving in your stack

Export the model and serve it from .NET or a small Python service, with a React chat UI in front.

### Resources
- repo: [ONNX Runtime GenAI](https://github.com/microsoft/onnxruntime-genai)

### Checkpoint questions
1. What did you measure for serving: tokens per second, memory, or both?

## Project: your own chat model in a web app {project}

Deliver the repo, the training logs and loss curves, a model card with data sources, licences, limits and eval results, and a short write-up on what data quality taught you.

### Checkpoint questions
1. Which single change improved the model most: data, size or training time?
