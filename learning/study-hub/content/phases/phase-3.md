---
number: 3
title: Retrieval-augmented generation
weeks: 10-14
goal: Answer questions from your own documents, with citations, and measure retrieval separately from the answer.
---

## Ingestion and chunking

RAG starts with getting documents into small, searchable pieces.

- Parse PDF, Markdown and HTML into clean text and keep the source and heading for each piece.
- Chunk by structure first (headings, paragraphs) and by size second.
- Chunk size is a trade-off: small chunks are precise, large chunks keep context.

### Resources
- course: [DeepLearning.AI short courses](https://www.deeplearning.ai/short-courses/)

### Checkpoint questions
1. Why does chunk size change retrieval quality?
2. What metadata would you keep with each chunk?

## Embeddings and vector search

An embedding model turns text into a vector. Searching means finding the vectors closest to the question's vector, usually by cosine similarity.

- pgvector adds a vector column and index to PostgreSQL and works with EF Core through Npgsql.
- Azure AI Search is a managed option if you are already on Azure.
- Re-embed everything when you change the embedding model; vectors from different models are not comparable.

### Resources
- repo: [pgvector](https://github.com/pgvector/pgvector)

### Checkpoint questions
1. Why can you not mix embeddings from two different models?

## Hybrid search and reranking

Keyword search finds exact terms, vector search finds meaning. Combining them, then reranking the top results, usually beats either alone.

- BM25 (keyword) plus vector search, merged by rank.
- A reranker rescoring the top candidates improves precision at small cost.
- SQLite FTS5 gives you BM25 with no extra infrastructure, which is how the Study Hub tutor retrieves.

### Checkpoint questions
1. When would keyword search beat vector search?

## Citations and retrieval evals

Users trust answers they can check. Return the source of every claim, and evaluate retrieval on its own.

- Measure recall at k: was the right chunk in the top k results?
- Evaluate the answer separately from the retrieval step.
- Tell the model to say when the material does not cover the question.

### Checkpoint questions
1. How do you tell a retrieval failure from a generation failure?

## Project: chat with your docs {project}

Ingest a folder of your own engineering documents, answer questions with inline citations, and show the source snippets in a React side panel. Add an eval set of 50 questions with expected sources.

### Checkpoint questions
1. What recall at k did your system reach, and what changed it most?
