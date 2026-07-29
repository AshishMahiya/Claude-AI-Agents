import path from "node:path";
import { readJson, writeJsonAtomic } from "../util/io.js";
import type { FileIndex } from "./fileIndex.js";
import type { Context } from "../context.js";

// Hand-written BM25 over identifiers, path segments, and any stored summary
// text. No embeddings, no native deps — this is the "semantic search" the
// source plan asks for, made honest: it's lexical over agent-written prose,
// which is where the actual semantic signal lives.

interface Posting {
  df: number; // document frequency
  postings: Record<string, number>; // docId -> term frequency
}

interface LexicalFile {
  docLengths: Record<string, number>;
  avgDocLength: number;
  index: Record<string, Posting>;
  docCount: number;
}

const LEXICAL_FILE = "lexical.json";

function tokenize(s: string): string[] {
  return s
    .replace(/([a-z])([A-Z])/g, "$1 $2") // camelCase split
    .split(/[^A-Za-z0-9]+/)
    .map((t) => t.toLowerCase())
    .filter((t) => t.length > 1);
}

export function buildLexicalIndex(ctx: Context, index: FileIndex, extraDocs: Record<string, string> = {}): LexicalFile {
  const docs: Record<string, string> = { ...extraDocs };
  for (const f of index.all()) {
    const symbolNames = index.getSymbols(f.path).map((s) => s.name).join(" ");
    docs[f.path] = [f.path, f.module, symbolNames].join(" ");
  }

  const idx: Record<string, Posting> = {};
  const docLengths: Record<string, number> = {};
  let totalLen = 0;

  for (const [docId, text] of Object.entries(docs)) {
    const terms = tokenize(text);
    docLengths[docId] = terms.length;
    totalLen += terms.length;
    const seen = new Map<string, number>();
    for (const t of terms) seen.set(t, (seen.get(t) ?? 0) + 1);
    for (const [term, tf] of seen) {
      if (!idx[term]) idx[term] = { df: 0, postings: {} };
      idx[term].df++;
      idx[term].postings[docId] = tf;
    }
  }

  const docCount = Object.keys(docs).length;
  const lex: LexicalFile = { docLengths, avgDocLength: docCount ? totalLen / docCount : 0, index: idx, docCount };
  writeJsonAtomic(path.join(ctx.cacheDir, LEXICAL_FILE), lex);
  return lex;
}

export function loadLexicalIndex(ctx: Context): LexicalFile {
  return readJson(path.join(ctx.cacheDir, LEXICAL_FILE), { docLengths: {}, avgDocLength: 0, index: {}, docCount: 0 });
}

export function bm25Search(lex: LexicalFile, query: string, k = 10): { docId: string; score: number }[] {
  const terms = tokenize(query);
  const scores = new Map<string, number>();
  const k1 = 1.5;
  const b = 0.75;

  for (const term of terms) {
    const posting = lex.index[term];
    if (!posting) continue;
    const idf = Math.log(1 + (lex.docCount - posting.df + 0.5) / (posting.df + 0.5));
    for (const [docId, tf] of Object.entries(posting.postings)) {
      const dl = lex.docLengths[docId] ?? lex.avgDocLength;
      const norm = tf * (k1 + 1) / (tf + k1 * (1 - b + (b * dl) / (lex.avgDocLength || 1)));
      scores.set(docId, (scores.get(docId) ?? 0) + idf * norm);
    }
  }

  return [...scores.entries()]
    .map(([docId, score]) => ({ docId, score }))
    .sort((a, b2) => b2.score - a.score)
    .slice(0, k);
}
