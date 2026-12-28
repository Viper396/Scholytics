"use client";

import React, { useState } from "react";
import snapshot from "./snapshot.json";
import styles from "./ranking.module.css";

const methods = [
  { id: "dense", name: "Dense", color: "#b5c6fc" },
  { id: "keyword", name: "BM25", color: "#b2d9bb" },
  { id: "hybrid", name: "Hybrid", color: "#ff996d" },
] as const;

const definitions = {
  ndcg: ["nDCG@5", "Rewards putting the most relevant papers first. A perfect order scores 1."],
  precision: ["Precision@5", "How many of the first five results are relevant, divided by five."],
  recall: ["Recall@5", "The share of relevant papers in the pool found in the first five results."],
};
type Metric = keyof typeof definitions;
type Method = typeof methods[number]["id"];
const cases = snapshot.cases;
const count = new Set(cases.flatMap(row => row.papers.map(paper => paper.id))).size;
const repo = "https://github.com/Viper396/Scholytics";

export default function Explorer() {
  const [metric, setMetric] = useState<Metric>("ndcg");
  const [index, setIndex] = useState(1);
  const [sort, setSort] = useState<Method>("hybrid");
  const selected = cases[index];
  const papers = [...selected.papers].sort((a, b) =>
    (a.ranks[sort] ?? Infinity) - (b.ranks[sort] ?? Infinity)
  );

  return (
    <div className={styles.report}>
      <div className={styles.overview}>
        <div>
          <h1>Ranking explorer<span>.</span></h1>
          <p>Compare semantic similarity, keyword matching and a blend of both across {cases.length} queries and {count} unique papers.</p>
          <p>Each query has eight graded candidates. This small offline benchmark measures ranking within those pools. Live arXiv results vary.</p>
          <a href={repo + "/blob/main/evaluation/ranking_snapshot.py"}>Python benchmark ↗</a>
          <a href={repo + "/blob/main/evaluation/dataset.json"}>Graded dataset ↗</a>
        </div>
        <div className={styles.chart}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Mean score</h2>
            <select aria-label="Evaluation metric" value={metric} onChange={e => setMetric(e.target.value as Metric)}>
              {Object.entries(definitions).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <div aria-live="polite">
            {methods.map(({ id, name, color }) => {
              const mean = cases.reduce((sum, row) => sum + row.scores[id][metric], 0) / cases.length;
              return (
                <div className={styles.bar} key={id}>
                  {name}
                  <div><div style={{ width: mean * 100 + "%", background: color }} /></div>
                  <strong>{mean.toFixed(4)}</strong>
                </div>
              );
            })}
            <p>{definitions[metric][1]}</p>
          </div>
        </div>
      </div>
      <details className={styles.method}>
        <summary>How the rankings are computed</summary>
        <p>Dense ranks titles and abstracts by cosine similarity using {snapshot.model}. BM25 builds a fresh keyword index for each pool. A dash means no keyword matched. Hybrid adds 1 / (10 + rank) for each available rank, with equal weights. Ties use arXiv ID.</p>
        <p>Grades run from 0 (unrelated) to 3 (highly relevant). Precision and recall count grades 2 and 3. The queries were also used for tuning, so these scores describe this dataset only.</p>
      </details>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Inspect a query</h2>
        <select aria-label="Research topic" value={index} onChange={e => setIndex(Number(e.target.value))}>
          {cases.map((row, i) => <option key={row.domain} value={i}>{row.domain}</option>)}
        </select>
      </div>
      <p className={styles.query} aria-live="polite">{selected.query}</p>
      <p>Choose a column to reorder the papers. Scores under each method show {definitions[metric][0]} for this query.</p>
      <table key={index}>
        <thead>
          <tr>
            <th scope="col">Paper &amp; grading notes</th>
            <th scope="col">Grade</th>
            {methods.map(({ id, name }) => (
              <th key={id} scope="col" aria-sort={sort === id ? "ascending" : "none"}>
                <button onClick={() => setSort(id)} aria-label={"Sort by " + name}>
                  {name}{sort === id && " ↑"}
                  <small>{selected.scores[id][metric].toFixed(3)}</small>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {papers.map(paper => (
            <tr key={paper.id}>
              <td>
                <details>
                  <summary>{paper.title}</summary>
                  <p>{paper.note}</p>
                  <a href={"https://arxiv.org/abs/" + paper.id} target="_blank" rel="noreferrer">arXiv {paper.id} ↗</a>
                </details>
              </td>
              <td><span className={paper.grade >= 2 ? styles.relevant : ""}>{paper.grade}</span></td>
              {methods.map(({ id }) => (
                <td key={id} className={sort === id ? styles.sorted : ""}>{paper.ranks[id] ?? "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
