"use client";

import React from "react";

export type ComparisonPaper = {
  arxiv_id: string;
  title: string;
  entry_url: string;
  pdf_url?: string;
  published: string;
  authors: string[];
  research_question: string;
  method: string;
  datasets_or_setup: string;
  reported_findings: string;
  limitations: string;
};

export type ComparisonResult = {
  papers: ComparisonPaper[];
  similarities: string[];
  differences: string[];
  research_gaps: string[];
  disclaimer: string;
};

export type ComparisonMatrixProps = {
  isComparing: boolean;
  comparisonError: string | null;
  comparisonResult: ComparisonResult | null;
  onClose: () => void;
  onRetry: () => void;
};

const dimensions = [
  ["Objective", "research_question"],
  ["Proposed method", "method"],
  ["Datasets / setup", "datasets_or_setup"],
  ["Reported findings", "reported_findings"],
  ["Author limitations", "limitations"],
] as const;

function ComparisonCards({ papers }: { papers: ComparisonPaper[] }) {
  return (
    <div className="space-y-3">
      {papers.map((paper, index) => (
        <article key={paper.arxiv_id} className="rounded-lg border border-line bg-paper p-3 text-sm">
          <div className="flex justify-between text-xs text-accent">
            <a href={paper.entry_url} target="_blank" rel="noreferrer">arXiv {paper.arxiv_id} ↗</a>
            {paper.pdf_url && <a href={paper.pdf_url} target="_blank" rel="noreferrer">PDF ↗</a>}
          </div>
          <h3 className="my-2 text-lg font-bold leading-tight">{index + 1}. {paper.title}</h3>
          <p className="text-xs text-muted">{[paper.published?.slice(0, 4), paper.authors[0]].filter(Boolean).join(" · ")}</p>
          <dl>
            {dimensions.map(([label, key]) => (
              <div key={key} className="mt-3 border-t border-line pt-2">
                <dt className="font-semibold text-accent">{label}</dt>
                <dd className="mt-1">{paper[key]}</dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
    </div>
  );
}

export default function ComparisonMatrix({
  isComparing,
  comparisonError,
  comparisonResult,
  onClose,
  onRetry,
}: ComparisonMatrixProps) {
  const [compact, setCompact] = React.useState(false);
  React.useEffect(() => {
    const mobile = window.matchMedia?.("(max-width: 800px)");
    if (!mobile) return;
    const update = () => setCompact(mobile.matches);
    update();
    mobile.addEventListener("change", update);
    return () => mobile.removeEventListener("change", update);
  }, []);

  return (
    <section
      className="mb-8 rounded-xl border border-line bg-panel p-5 sm:p-6 shadow-lg transition-all"
      aria-label="Comparative analysis matrix"
    >
      {/* Header bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-wash text-accent">
            <span className="text-sm font-bold" aria-hidden="true">⇄</span>
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold tracking-tight text-ink">
              Comparative Analysis Matrix
            </h3>
            <p className="text-xs text-muted">
              Dimensional comparison extracted from author-reported abstracts (2–4 papers)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {comparisonResult && (
            <span className="rounded border border-line bg-wash px-2.5 py-1 font-mono text-xs font-semibold text-accent">
              {comparisonResult.papers.length} Papers Compared
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line bg-wash px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-rose-500/40 hover:text-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-label="Close comparison matrix"
          >
            ✕ Close
          </button>
        </div>
      </div>

      {/* Loading State */}
      {isComparing && (
        <div className="py-10 text-center" role="status" aria-live="polite">
          <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <p className="mt-3 text-sm font-semibold text-ink">
            Extracting comparative matrix from selected papers…
          </p>
          <p className="mt-1 text-xs text-muted">
            Analyzing research objectives, methodologies, reported findings, and limitations.
          </p>
        </div>
      )}

      {/* Error State */}
      {comparisonError && !isComparing && (
        <div
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-xs font-medium text-rose-800"
          role="alert"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="leading-relaxed">{comparisonError}</p>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg bg-rose-700 hover:bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              Retry Comparison
            </button>
          </div>
        </div>
      )}

      {/* Comparison Results */}
      {comparisonResult && !isComparing && (
        <div className="space-y-5">
          {compact ? <ComparisonCards papers={comparisonResult.papers} /> : (
          <div className="overflow-x-auto rounded-lg border border-line bg-paper">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-wash">
                  <th className="w-40 min-w-[140px] p-3.5 text-xs font-bold text-accent sticky left-0 bg-wash z-10 border-r border-line shadow-[2px_0_8px_rgba(0,0,0,0.3)]">
                    Dimension
                  </th>
                  {comparisonResult.papers.map((p, idx) => (
                    <th
                      key={p.arxiv_id}
                      className={`p-3.5 font-semibold text-ink min-w-[220px] ${
                        idx > 0 ? "border-l border-line" : ""
                      }`}
                      style={{ width: `${Math.floor(100 / (comparisonResult.papers.length + 1))}%` }}
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <a
                            href={p.entry_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-xs font-semibold text-accent hover:underline"
                          >
                            arXiv:{p.arxiv_id}
                          </a>
                          {p.pdf_url && (
                            <a
                              href={p.pdf_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded border border-line bg-panel px-1.5 py-0.5 font-mono text-xs text-accent hover:border-accent"
                            >
                              PDF ↗
                            </a>
                          )}
                        </div>
                        <a
                          href={p.entry_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="line-clamp-2 font-semibold text-xs text-ink hover:text-accent hover:underline leading-snug"
                        >
                          {p.title}
                        </a>
                        <span className="text-xs text-muted">
                          {p.published ? p.published.slice(0, 4) : ""} ·{" "}
                          {p.authors.length > 0 ? `${p.authors[0]} et al.` : ""}
                        </span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {/* Row 1: Objective */}
                <tr className="hover:bg-panel/60 transition-colors">
                  <td className="p-3.5 text-xs font-semibold text-accent bg-panel sticky left-0 z-10 align-top border-r border-line shadow-[2px_0_8px_rgba(0,0,0,0.3)]">
                    Objective
                  </td>
                  {comparisonResult.papers.map((p, idx) => (
                    <td
                      key={p.arxiv_id}
                      className={`p-3.5 leading-relaxed text-ink align-top text-xs sm:text-sm ${
                        idx > 0 ? "border-l border-line" : ""
                      }`}
                    >
                      {p.research_question}
                    </td>
                  ))}
                </tr>

                {/* Row 2: Method */}
                <tr className="hover:bg-panel/60 transition-colors">
                  <td className="p-3.5 text-xs font-semibold text-accent bg-panel sticky left-0 z-10 align-top border-r border-line shadow-[2px_0_8px_rgba(0,0,0,0.3)]">
                    Proposed Method
                  </td>
                  {comparisonResult.papers.map((p, idx) => (
                    <td
                      key={p.arxiv_id}
                      className={`p-3.5 leading-relaxed text-ink align-top text-xs sm:text-sm ${
                        idx > 0 ? "border-l border-line" : ""
                      }`}
                    >
                      {p.method}
                    </td>
                  ))}
                </tr>

                {/* Row 3: Datasets & Setup */}
                <tr className="hover:bg-panel/60 transition-colors">
                  <td className="p-3.5 text-xs font-semibold text-accent bg-panel sticky left-0 z-10 align-top border-r border-line shadow-[2px_0_8px_rgba(0,0,0,0.3)]">
                    Datasets / Setup
                  </td>
                  {comparisonResult.papers.map((p, idx) => (
                    <td
                      key={p.arxiv_id}
                      className={`p-3.5 leading-relaxed align-top text-xs sm:text-sm ${
                        idx > 0 ? "border-l border-line" : ""
                      } ${
                        p.datasets_or_setup.includes("Not explicitly")
                          ? "text-muted italic"
                          : "text-ink"
                      }`}
                    >
                      {p.datasets_or_setup}
                    </td>
                  ))}
                </tr>

                {/* Row 4: Findings */}
                <tr className="hover:bg-panel/60 transition-colors">
                  <td className="p-3.5 text-xs font-semibold text-accent bg-panel sticky left-0 z-10 align-top border-r border-line shadow-[2px_0_8px_rgba(0,0,0,0.3)]">
                    Reported Findings
                  </td>
                  {comparisonResult.papers.map((p, idx) => (
                    <td
                      key={p.arxiv_id}
                      className={`p-3.5 leading-relaxed text-ink align-top text-xs sm:text-sm ${
                        idx > 0 ? "border-l border-line" : ""
                      }`}
                    >
                      {p.reported_findings}
                    </td>
                  ))}
                </tr>

                {/* Row 5: Limitations */}
                <tr className="hover:bg-panel/60 transition-colors">
                  <td className="p-3.5 text-xs font-semibold text-accent bg-panel sticky left-0 z-10 align-top border-r border-line shadow-[2px_0_8px_rgba(0,0,0,0.3)]">
                    Author Limitations
                  </td>
                  {comparisonResult.papers.map((p, idx) => (
                    <td
                      key={p.arxiv_id}
                      className={`p-3.5 leading-relaxed align-top text-xs sm:text-sm ${
                        idx > 0 ? "border-l border-line" : ""
                      } ${
                        p.limitations.includes("Not explicitly")
                          ? "text-muted italic"
                          : "text-rose-800"
                      }`}
                    >
                      {p.limitations}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          )}

          {/* Synthesized Cross-Paper Analysis */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Similarities */}
            <div className="rounded-lg border border-line bg-paper p-4">
              <div className="mb-2 flex items-center gap-1.5">
                <span className="text-accent font-bold" aria-hidden="true">✓</span>
                <h4 className="text-xs font-bold text-accent">
                  Similarities &amp; Consensus
                </h4>
              </div>
              <ul className="space-y-1.5 text-xs text-muted">
                {comparisonResult.similarities.length > 0 ? (
                  comparisonResult.similarities.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-accent font-bold mt-0.5">•</span>
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-xs text-muted italic">
                    No notable commonalities identified in abstracts.
                  </li>
                )}
              </ul>
            </div>

            {/* Differences */}
            <div className="rounded-lg border border-line bg-paper p-4">
              <div className="mb-2 flex items-center gap-1.5">
                <span className="text-accent font-bold" aria-hidden="true">≠</span>
                <h4 className="text-xs font-bold text-accent">
                  Methodological Differences
                </h4>
              </div>
              <ul className="space-y-1.5 text-xs text-muted">
                {comparisonResult.differences.length > 0 ? (
                  comparisonResult.differences.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-accent font-bold mt-0.5">•</span>
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-xs text-muted italic">
                    No distinct divergence reported across abstracts.
                  </li>
                )}
              </ul>
            </div>

            {/* Research Gaps */}
            <div className="rounded-lg border border-line bg-paper p-4">
              <div className="mb-2 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-amber-800 font-bold" aria-hidden="true">?</span>
                  <h4 className="text-xs font-bold text-amber-800">
                    Potential Research Gaps
                  </h4>
                </div>
                <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-800">
                  Model Interpretation
                </span>
              </div>
              <ul className="space-y-1.5 text-xs text-muted">
                {comparisonResult.research_gaps.length > 0 ? (
                  comparisonResult.research_gaps.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-amber-800 font-bold mt-0.5">•</span>
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-xs text-muted italic">
                    No evident research gaps derived from reported limitations.
                  </li>
                )}
              </ul>
            </div>
          </div>

          {/* Disclaimer */}
          <p className="text-xs text-muted">
            ⚠ {comparisonResult.disclaimer}
          </p>
        </div>
      )}
    </section>
  );
}
