"use client";

import React, {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import TopicIndex from "../components/TopicIndex";
import { GRAPH_LIMIT, loadGraphSelection, saveGraphSelection } from "../components/graphSelection";
import { searchPapers } from "./searchPapers";
import {
  AVAILABLE_CATEGORIES, CURRENT_YEAR, LIMITS, MIN_YEAR,
  loadRecent, parseSearch, saveRecent, searchParams,
} from "./searchHistory";
import Nav from "../components/Nav";
import PaperCard, { PaperResult } from "../components/PaperCard";
import SynthesisPanel, {
  SynthesisSource,
  SynthesisValidation,
} from "../components/SynthesisPanel";
import ComparisonMatrix, { ComparisonResult } from "../components/ComparisonMatrix";

// ─── Types ────────────────────────────────────────────────────────────────────

type SearchResponse = {
  query: string;
  results: PaperResult[];
  total: number;
  ranking_note?: string | null;
};

type SummaryState = {
  loading: boolean;
  open: boolean;
  summary?: string;
  error?: string;
  model?: string;
};

type ReadingListEntry = {
  arxiv_id: string;
  title: string;
  authors: string[];
  published: string;
  pdf_url: string;
  entry_url: string;
  savedAt: string;
};

// ─── Constants ────────────────────────────────────────────────────────────────

const READING_LIST_STORAGE_KEY = "scholytics.readingList";

// ─── Storage Helpers ──────────────────────────────────────────────────────────

function loadReadingList(): ReadingListEntry[] {
  try {
    const raw = window.localStorage.getItem(READING_LIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as ReadingListEntry).arxiv_id === "string" &&
        typeof item.title === "string" &&
        Array.isArray(item.authors) &&
        item.authors.every((author: unknown) => typeof author === "string") &&
        typeof item.published === "string" &&
        typeof item.pdf_url === "string" &&
        typeof item.entry_url === "string",
    );
  } catch {
    return [];
  }
}

function saveReadingList(list: ReadingListEntry[]) {
  try {
    window.localStorage.setItem(READING_LIST_STORAGE_KEY, JSON.stringify(list));
  } catch {}
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SkeletonRankedList() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 4000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      className="flex flex-col gap-6"
      role="status"
      aria-label="Loading search results"
    >
      <p className="search-progress text-sm text-muted">
        {slow ? "Still searching. The first request after inactivity can take a minute." : "Searching arXiv…"}
      </p>
      {Array.from({ length: 4 }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-start gap-4 pb-6 border-b border-line/50"
        >
          <div className="h-6 w-8 rounded bg-wash animate-pulse shrink-0" />
          <div className="flex-1 space-y-3">
            <div className="h-6 w-3/4 rounded bg-wash animate-pulse" />
            <div className="h-4 w-1/3 rounded bg-wash animate-pulse" />
            <div className="flex gap-2">
              <div className="h-5 w-16 rounded bg-wash animate-pulse" />
              <div className="h-5 w-16 rounded bg-wash animate-pulse" />
            </div>
            <div className="space-y-1.5 pt-1">
              <div className="h-3.5 w-full rounded bg-wash animate-pulse" />
              <div className="h-3.5 w-5/6 rounded bg-wash animate-pulse" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function bibliography(list: ReadingListEntry[]) {
  const escapeField = (value: string) => value.replace(/[\\{}%&#_$]/g, "\\$&");
  return list.map(({ arxiv_id, title, authors, published }) => {
    const id = escapeField(arxiv_id);
    return [
      `@misc{arxiv${arxiv_id.replace(/[^a-zA-Z0-9.]/g, "")},`,
      `  title = {{${escapeField(title)}}},`,
      `  author = {${authors.map(escapeField).join(" and ")}},`,
      `  year = {${published.slice(0, 4)}},`,
      `  eprint = {${id}},`,
      "  archivePrefix = {arXiv},",
      `  url = {https://arxiv.org/abs/${id}}`,
      "}",
    ].join("\n");
  }).join("\n\n");
}

function ReadingListPanel({
  list,
  onRemove,
  onClear,
  onClose,
}: {
  list: ReadingListEntry[];
  onRemove: (id: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current!;
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={dialogRef}
      onKeyDown={event => {
        if (event.key !== "Tab") return;
        const controls = event.currentTarget.querySelectorAll<HTMLElement>("button:enabled, a[href]");
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}
      onClick={event => {
        if (event.target === event.currentTarget && event.clientX < event.currentTarget.getBoundingClientRect().left) onClose();
      }}
      className="reading-drawer fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-line bg-panel p-6 shadow-2xl"
      role="dialog"
      aria-label="Saved papers reading list"
    >
      <div className="flex items-center justify-between border-b border-line pb-4">
        <div className="flex items-center gap-2">
          <svg className="h-4 w-4 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
          </svg>
          <h2 className="text-base font-bold text-ink">
            Reading List ({list.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-xs text-muted hover:text-ink"
          aria-label="Close reading list"
        >
          ✕
        </button>
      </div>

      <div className="flex-1 overflow-y-auto py-4 space-y-3">
        {list.length === 0 ? (
          <p className="text-xs text-muted">
            No saved papers yet. Click &ldquo;Save&rdquo; on any paper to add it here.
          </p>
        ) : (
          list.map((entry) => (
            <div
              key={entry.arxiv_id}
              className="rounded-lg border border-line bg-wash p-3 text-xs flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <a
                  href={entry.entry_url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-ink hover:text-accent hover:underline leading-snug line-clamp-2"
                >
                  {entry.title}
                </a>
                <button
                  type="button"
                  onClick={() => onRemove(entry.arxiv_id)}
                  className="text-muted hover:text-rose-800 p-0.5"
                  aria-label={`Remove ${entry.title} from reading list`}
                >
                  ✕
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted">
                <span>{entry.authors[0] || "Unknown"}</span>
                <div className="flex items-center gap-2">
                  <a
                    href={entry.entry_url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-accent hover:underline"
                  >
                    arXiv ↗
                  </a>
                  <a
                    href={entry.pdf_url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-accent hover:underline"
                  >
                    PDF ↗
                  </a>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {list.length > 0 && (
        <div className="border-t border-line pt-3 flex justify-between items-center">
          <a download="scholytics.bib" className="bg-ink text-paper rounded px-3 py-2 text-sm"
            href={`data:text/plain;charset=utf-8,${encodeURIComponent(bibliography(list))}`}>
            Export BibTeX
          </a>
          <button
            type="button"
            onClick={onClear}
            className="text-xs text-rose-800 hover:underline"
          >
            Clear reading list
          </button>
        </div>
      )}
    </dialog>
  );
}

// ─── Main Discover Component ──────────────────────────────────────────────────

export default function Home() {
  const [queryInput, setQueryInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [yearFrom, setYearFrom] = useState<number>(MIN_YEAR);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [maxResults, setMaxResults] = useState<number>(10);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [results, setResults] = useState<PaperResult[]>([]);
  const [rankingNote, setRankingNote] = useState<string | null>(null);

  // Expanded abstracts & local summaries
  const [expandedAbstracts, setExpandedAbstracts] = useState<Record<string, boolean>>({});
  const [summaryById, setSummaryById] = useState<Record<string, SummaryState>>({});

  // Graph selections
  const [selectedForGraph, setSelectedForGraph] = useState<string[]>([]);

  // Compare selection
  const [selectedForCompare, setSelectedForCompare] = useState<string[]>([]);
  const [isComparing, setIsComparing] = useState(false);
  const [comparisonError, setComparisonError] = useState<string | null>(null);
  const [comparisonResult, setComparisonResult] = useState<ComparisonResult | null>(null);
  const comparisonRef = useRef<HTMLDivElement>(null);
  const [showComparisonView, setShowComparisonView] = useState(false);

  // Synthesis state
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [isSynthesisComplete, setIsSynthesisComplete] = useState(false);
  const [synthesisText, setSynthesisText] = useState("");
  const [synthesisError, setSynthesisError] = useState<string | null>(null);
  const [synthesisSources, setSynthesisSources] = useState<SynthesisSource[]>([]);
  const [synthesisValidation, setSynthesisValidation] = useState<SynthesisValidation | null>(null);
  const [copyLabel, setCopyLabel] = useState("Copy");

  // Reading list state
  const [readingList, setReadingList] = useState<ReadingListEntry[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [activeParams, setActiveParams] = useState("");
  const [linkStatus, setLinkStatus] = useState("Copy search link");
  const [showReadingList, setShowReadingList] = useState(false);

  // Refs for tracking search and stream cancellation
  const [storageReady, setStorageReady] = useState(false);
  const searchRequestIdRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);
  const synthesisAbortRef = useRef<AbortController | null>(null);
  const synthesisReaderRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const searchCacheRef = useRef<Map<string, SearchResponse>>(new Map());

  // ── Initialization from LocalStorage ───────────────────────────────────────

  useEffect(() => {
    setSelectedForGraph(loadGraphSelection());
    setReadingList(loadReadingList());
    setRecent(loadRecent());
    setStorageReady(true);
    return () => {
      searchAbortRef.current?.abort();
      synthesisAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (storageReady) saveGraphSelection(selectedForGraph);
  }, [selectedForGraph, storageReady]);

  useEffect(() => {
    if (!showReadingList) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowReadingList(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [showReadingList]);

  const savedIds = useMemo(() => new Set(readingList.map((e) => e.arxiv_id)), [readingList]);
  const normalizedSelectedForGraph = useMemo(
    () => selectedForGraph.map((id) => id.trim()),
    [selectedForGraph],
  );

  const activeFilterCount =
    (yearFrom > MIN_YEAR ? 1 : 0) +
    selectedCategories.length +
    (maxResults !== 10 ? 1 : 0);

  // ── Search Execution ───────────────────────────────────────────────────────

  const buildCacheKey = useCallback(
    (q: string, y: number, cats: string[], maxR: number) => {
      const sortedCats = [...cats].sort().join(",");
      return `${q.trim().toLowerCase()}__${y}__${sortedCats}__${maxR}`;
    },
    [],
  );

  const cancelActiveSynthesis = useCallback(() => {
    if (synthesisReaderRef.current) {
      synthesisReaderRef.current.cancel().catch(() => {});
      synthesisReaderRef.current = null;
    }
    if (synthesisAbortRef.current) {
      synthesisAbortRef.current.abort();
      synthesisAbortRef.current = null;
    }
    setIsSynthesizing(false);
    setSynthesisText("");
    setSynthesisError(null);
    setSynthesisSources([]);
    setSynthesisValidation(null);
    setIsSynthesisComplete(false);
  }, []);

  const runSearch = useCallback(
    async (
      searchQuery: string,
      year = yearFrom,
      cats = selectedCategories,
      maxR = maxResults,
    ) => {
      const trimmed = searchQuery.trim();
      if (!trimmed) return;

      const params = searchParams(trimmed, year, cats, maxR);
      window.history.replaceState(null, "", "/?" + params);
      setActiveParams(params);
      setLinkStatus("Copy search link");
      cancelActiveSynthesis();
      setSelectedForCompare([]);
      setComparisonResult(null);
      setComparisonError(null);
      setRankingNote(null);
      setShowComparisonView(false);

      const cacheKey = buildCacheKey(trimmed, year, cats, maxR);
      const cached = searchCacheRef.current.get(cacheKey);

      if (cached) {
        if (searchAbortRef.current) {
          searchAbortRef.current.abort();
          searchAbortRef.current = null;
        }
        searchRequestIdRef.current += 1;
        setIsLoading(false);
        setHasSearched(true);
        setActiveQuery(trimmed);
        setErrorMessage(null);
        setRecent(saveRecent(params));
        setResults(cached.results);
        setRankingNote(cached.ranking_note || null);
        return;
      }

      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
      }
      const controller = new AbortController();
      searchAbortRef.current = controller;

      const currentReqId = ++searchRequestIdRef.current;

      setIsLoading(true);
      setHasSearched(true);
      setActiveQuery(trimmed);
      setErrorMessage(null);

      try {
        const response = await searchPapers({
          query: trimmed,
          max_results: maxR,
          filters: {
            date_from: year > MIN_YEAR ? `${year}-01-01` : undefined,
            categories: cats.length > 0 ? cats : undefined,
          },
        }, controller.signal);

        if (controller.signal.aborted || currentReqId !== searchRequestIdRef.current) {
          return;
        }

        const data = (await response.json()) as SearchResponse;

        if (currentReqId !== searchRequestIdRef.current) return;

        if (searchCacheRef.current.size >= 20) {
          const oldest = searchCacheRef.current.keys().next().value;
          if (oldest) searchCacheRef.current.delete(oldest);
        }
        searchCacheRef.current.set(cacheKey, data);
        setRecent(saveRecent(params));
        setResults(data.results);
        setRankingNote(data.ranking_note || null);
      } catch (error) {
        if (controller.signal.aborted || currentReqId !== searchRequestIdRef.current) {
          return;
        }
        setErrorMessage(
          error instanceof Error ? error.message : "Failed to search arXiv papers.",
        );
        setResults([]);
      } finally {
        if (currentReqId === searchRequestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [yearFrom, selectedCategories, maxResults, buildCacheKey, cancelActiveSynthesis],
  );

  const restore = useCallback((params: string) => {
    const saved = parseSearch(params);
    if (!saved) return;
    setQueryInput(saved.query);
    setYearFrom(saved.year);
    setSelectedCategories(saved.categories);
    setMaxResults(saved.limit);
    void runSearch(saved.query, saved.year, saved.categories, saved.limit);
  }, [runSearch]);

  // Restore a deep link once, without resubmitting when a filter is edited.
  const restoreInitial = useRef(restore);
  useEffect(() => {
    const params = window.location.search;
    if (!params) return;
    const timer = window.setTimeout(() => restoreInitial.current(params), 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function copySearchLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin + "/?" + activeParams);
      setLinkStatus("Link copied");
    } catch {
      setLinkStatus("Copy URL from address bar");
    }
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    runSearch(queryInput);
  }

  function handleExampleClick(example: string) {
    setQueryInput(example);
    runSearch(example);
  }

  function toggleCategory(category: string) {
    setSelectedCategories((current) =>
      current.includes(category)
        ? current.filter((item) => item !== category)
        : [...current, category],
    );
  }

  function resetFilters() {
    setYearFrom(MIN_YEAR);
    setSelectedCategories([]);
    setMaxResults(10);
  }

  function resetSearch() {
    window.history.replaceState(null, "", "/");
    setActiveParams("");
    searchAbortRef.current?.abort();
    searchRequestIdRef.current++;
    cancelActiveSynthesis();
    resetFilters();
    setQueryInput("");
    setActiveQuery("");
    setHasSearched(false);
    setIsLoading(false);
    setResults([]);
    setErrorMessage(null);
    setRankingNote(null);
    setShowComparisonView(false);
    setSelectedForCompare([]);
  }

  function toggleAbstract(arxivId: string) {
    setExpandedAbstracts((current) => ({
      ...current,
      [arxivId]: !current[arxivId],
    }));
  }

  function toggleGraphSelection(arxivId: string) {
    setSelectedForGraph((current) =>
      current.includes(arxivId)
        ? current.filter((id) => id !== arxivId)
        : [...current, arxivId],
    );
  }

  function toggleComparePaper(arxivId: string) {
    setSelectedForCompare((current) => {
      if (current.includes(arxivId)) {
        return current.filter((id) => id !== arxivId);
      }
      if (current.length >= 4) return current;
      return [...current, arxivId];
    });
  }

  function toggleSavedPaper(paper: PaperResult) {
    setReadingList((current) => {
      let updated: ReadingListEntry[];
      if (current.some((e) => e.arxiv_id === paper.arxiv_id)) {
        updated = current.filter((e) => e.arxiv_id !== paper.arxiv_id);
      } else {
        updated = [
          ...current,
          {
            arxiv_id: paper.arxiv_id,
            title: paper.title,
            authors: paper.authors,
            published: paper.published,
            pdf_url: paper.pdf_url,
            entry_url: paper.entry_url,
            savedAt: new Date().toISOString(),
          },
        ];
      }
      saveReadingList(updated);
      return updated;
    });
  }

  async function summarizePaper(arxivId: string) {
    const existing = summaryById[arxivId];
    if (existing?.loading) return;
    if (existing?.summary && !existing.error) {
      setSummaryById((current) => ({
        ...current,
        [arxivId]: { ...current[arxivId], open: !current[arxivId]?.open },
      }));
      return;
    }

    setSummaryById((current) => ({
      ...current,
      [arxivId]: { ...current[arxivId], open: true, loading: true, error: undefined },
    }));

    const paper = results.find((p) => p.arxiv_id === arxivId);

    try {
      const response = await fetch(
        `/api/papers/${encodeURIComponent(arxivId)}/summarize`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: paper?.title,
            abstract: paper?.abstract,
          }),
        },
      );

      if (!response.ok) {
        let msg = "Summary unavailable right now.";
        try {
          const errData = await response.json();
          if (errData?.detail) {
            msg =
              typeof errData.detail === "string"
                ? errData.detail
                : JSON.stringify(errData.detail);
          }
        } catch {}
        throw new Error(msg);
      }

      const data = (await response.json()) as { arxiv_id: string; summary: string; model?: string };
      setSummaryById((current) => ({
        ...current,
        [arxivId]: {
          loading: false,
          open: true,
          summary: data.summary,
          model: data.model,
          error: undefined,
        },
      }));
    } catch (error) {
      setSummaryById((current) => ({
        ...current,
        [arxivId]: {
          loading: false,
          open: true,
          summary: undefined,
          error: error instanceof Error ? error.message : "Summary unavailable.",
        },
      }));
    }
  }

  // ── Topic Synthesis Stream ─────────────────────────────────────────────────

  async function generateSynthesis() {
    if (results.length === 0 || isSynthesizing) return;

    if (synthesisAbortRef.current) {
      synthesisAbortRef.current.abort();
    }
    const controller = new AbortController();
    synthesisAbortRef.current = controller;

    setIsSynthesizing(true);
    setIsSynthesisComplete(false);
    setSynthesisText("");
    setSynthesisError(null);
    setSynthesisSources([]);
    setSynthesisValidation(null);

    const papersPayload = results.slice(0, 5).map((p) => ({
      arxiv_id: p.arxiv_id,
      title: p.title,
      authors: p.authors,
      abstract: p.abstract,
      published: p.published,
      categories: p.categories,
      entry_url: p.entry_url,
      pdf_url: p.pdf_url,
    }));

    try {
      const response = await fetch("/api/search/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: activeQuery,
          arxiv_ids: papersPayload.map(paper => paper.arxiv_id),
          papers: papersPayload,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let msg = "Synthesis unavailable right now.";
        try {
          const errData = await response.json();
          if (errData?.detail) {
            msg =
              typeof errData.detail === "string"
                ? errData.detail
                : JSON.stringify(errData.detail);
          }
        } catch {}
        throw new Error(msg);
      }

      if (!response.body) {
        throw new Error("Readable stream not supported by server.");
      }

      if (controller.signal.aborted) return;
      const reader = response.body.getReader();
      synthesisReaderRef.current = reader;
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (controller.signal.aborted) return;
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || "";

        for (const eventBlock of events) {
          if (!eventBlock.trim()) continue;

          let eventType = "message";
          const parts: string[] = [];

          const lines = eventBlock.split(/\r?\n/);
          for (const line of lines) {
            if (line.startsWith("event:")) {
              eventType = line.replace("event:", "").trim();
            } else if (line.startsWith("data:")) {
              const piece = line.slice(5);
              parts.push(piece.startsWith(" ") ? piece.slice(1) : piece);
            }
          }

          const dataStr = parts.join("\n");
          if (eventType === "done") {
            setIsSynthesisComplete(true);
            return;
          }
          if (eventType === "sources") {
            try {
              const parsed = JSON.parse(dataStr);
              if (Array.isArray(parsed)) setSynthesisSources(parsed);
            } catch {}
          } else if (eventType === "validation") {
            try {
              const parsed = JSON.parse(dataStr);
              setSynthesisValidation(parsed);
            } catch {}
          } else if (eventType === "error") {
            setSynthesisError(dataStr || "Error during synthesis generation.");
            return;
          } else if (eventType === "message") {
            setSynthesisText((current) => current + dataStr);
          }
        }
      }

      setIsSynthesisComplete(true);
    } catch (error) {
      if (controller.signal.aborted) return;
      setSynthesisError(
        error instanceof Error ? error.message : "Failed to generate synthesis.",
      );
    } finally {
      if (synthesisAbortRef.current === controller) {
        setIsSynthesizing(false);
      }
    }
  }

  function cancelSynthesis() {
    cancelActiveSynthesis();
  }

  function copySynthesis() {
    if (!synthesisText) return;
    try {
      navigator.clipboard.writeText(synthesisText);
      setCopyLabel("Copied!");
      setTimeout(() => setCopyLabel("Copy"), 2000);
    } catch {}
  }

  // ── Compare Action ─────────────────────────────────────────────────────────

  async function generateComparison() {
    const targetIds = selectedForCompare;

    if (targetIds.length < 2) {
      setComparisonError("Select at least 2 papers to compare.");
      setShowComparisonView(true);
      return;
    }

    const clientPapers = targetIds.slice(0, 4).map((id) => {
      const p = results.find((r) => r.arxiv_id === id);
      return {
        arxiv_id: id,
        title: p?.title || id,
        authors: p?.authors || [],
        abstract: p?.abstract || "",
        published: p?.published || "",
        categories: p?.categories || [],
        pdf_url: p?.pdf_url || `https://arxiv.org/pdf/${id}`,
        entry_url: p?.entry_url || `https://arxiv.org/abs/${id}`,
      };
    });

    const requestId = searchRequestIdRef.current;
    setComparisonResult(null);
    setIsComparing(true);
    setComparisonError(null);
    setShowComparisonView(true);

    try {
      const response = await fetch("/api/papers/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          arxiv_ids: targetIds.slice(0, 4),
          papers: clientPapers,
        }),
      });

      if (!response.ok) {
        let msg = "Comparison matrix unavailable.";
        try {
          const errData = await response.json();
          if (errData?.detail) msg = String(errData.detail);
        } catch {}
        throw new Error(msg);
      }

      const data = (await response.json()) as ComparisonResult;
      if (requestId === searchRequestIdRef.current) setComparisonResult(data);
    } catch (error) {
      if (requestId !== searchRequestIdRef.current) return;
      setComparisonError(
        error instanceof Error ? error.message : "Failed to compare papers.",
      );
    } finally {
      setIsComparing(false);
    }
  }

  useEffect(() => {
    if (showComparisonView) comparisonRef.current?.scrollIntoView?.({ block: "start" });
  }, [showComparisonView]);

  // ── Derived State ──────────────────────────────────────────────────────────

  const showEmptyPrompt = !hasSearched && !isLoading && !errorMessage;
  const showNoResults =
    !isLoading && !errorMessage && hasSearched && results.length === 0;

  return (
    <div className="min-h-screen bg-paper text-ink">
      {/* Navigation Header */}
      <Nav
        selectedIds={selectedForGraph}
        savedCount={readingList.length}
        search={activeParams}
        onHome={resetSearch}
        onOpenSaved={() => setShowReadingList(true)}
      />

      {/* Reading list overlay */}
      {showReadingList && (
          <ReadingListPanel
            list={readingList}
            onRemove={(id) => {
              setReadingList((current) => {
                const updated = current.filter((e) => e.arxiv_id !== id);
                saveReadingList(updated);
                return updated;
              });
            }}
            onClear={() => {
              setReadingList([]);
              saveReadingList([]);
            }}
            onClose={() => setShowReadingList(false)}
          />
      )}

      {/* Main Workspace Container */}
      <main className="page-container py-6 sm:py-8 flex flex-col gap-6">
        <section className="search-area">
          {selectedForGraph.length >= GRAPH_LIMIT && (
            <p role="status" className="mb-3 text-sm">
              Graph full (25 papers). Remove a paper or{" "}
              <button className="underline" onClick={() => setSelectedForGraph([])}>clear graph selection</button>.
            </p>
          )}
          {!hasSearched && (
            <div className="intro">
              <h1>Discover research<span>.</span></h1>
              <p>Search arXiv, compare papers and trace connections between authors and fields.</p>
            </div>
          )}
          <form role="search" onSubmit={handleSearchSubmit}>
            <div className="search-box">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
              </svg>
              <input type="search" value={queryInput} maxLength={400} required
                onChange={(event) => setQueryInput(event.target.value)}
                aria-label="Search arXiv topics" placeholder="Search arXiv topics" />
              <button disabled={!queryInput.trim()}>Search <span aria-hidden="true">→</span></button>
            </div>
            <div className="filters">
              <select aria-label="Earliest publication year" value={yearFrom} onChange={e => setYearFrom(Number(e.target.value))}>
                <option value={MIN_YEAR}>All years</option>
                {Array.from({ length: CURRENT_YEAR - MIN_YEAR }, (_, i) =>
                  <option key={i} value={CURRENT_YEAR - i}>Since {CURRENT_YEAR - i}</option>
                )}
              </select>
              <select aria-label="Result count" value={maxResults} onChange={e => setMaxResults(Number(e.target.value))}>
                {LIMITS.map(n => <option key={n} value={n}>{n} papers</option>)}
              </select>
              <div role="group" aria-label="Research category filters">
                {AVAILABLE_CATEGORIES.map(category => {
                  const active = selectedCategories.includes(category);
                  return (
                    <button type="button" key={category} onClick={() => toggleCategory(category)}
                      aria-pressed={active} aria-label={`${active ? "Remove" : "Add"} ${category} filter`}>
                      {category}
                    </button>
                  );
                })}
              </div>
              {activeFilterCount > 0 && (
                <button type="button" onClick={resetFilters} aria-label="Reset filters">
                  {activeFilterCount} active · Reset
                </button>
              )}
              {hasSearched && <button type="button" onClick={resetSearch}>New search</button>}
            </div>
          </form>
          {showEmptyPrompt && recent.length > 0 && (
            <div className="recent" aria-label="Recent searches" role="group">
              <span>Recent</span>
              {recent.map(params => {
                const item = parseSearch(params)!;
                const label = [item.query, ...item.categories, item.year > MIN_YEAR && item.year + "+",
                  item.limit !== 10 && item.limit + " papers"].filter(Boolean).join(" · ");
                return <button key={params} title={label} onClick={() => restore(params)}>{label}</button>;
              })}
              <button onClick={() => setRecent(saveRecent())}>Clear history</button>
            </div>
          )}
        </section>
        <div className="w-full">
          {/* Targeted Screen Reader Live Status Region */}
          <div className="sr-only" role="status" aria-live="polite">
            {isLoading
              ? "Searching arXiv research papers…"
              : hasSearched
              ? `Found ${results.length} papers for ${activeQuery}`
              : ""}
          </div>

          {/* Ranking Degraded Alert */}
          {rankingNote && !isLoading && (
            <div
              className="mb-4 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800"
              role="alert"
            >
              <span>⚠</span>
              <span>{rankingNote}</span>
            </div>
          )}

          {/* Comparison Matrix Modal/View */}
          {showComparisonView && (
            <div ref={comparisonRef} className="mb-6 scroll-mt-4">
              <ComparisonMatrix
                isComparing={isComparing}
                comparisonError={comparisonError}
                comparisonResult={comparisonResult}
                onClose={() => setShowComparisonView(false)}
                onRetry={() => generateComparison()}
              />
            </div>
          )}

          {showEmptyPrompt && <TopicIndex onSearch={handleExampleClick} />}

          {/* Loading Skeletons */}
          {isLoading && <SkeletonRankedList key={activeQuery} />}

          {/* Error State with Retry */}
          {!isLoading && errorMessage && (
            <div
              className="mx-auto max-w-xl rounded-xl border border-rose-500/40 bg-rose-500/10 p-5 text-center my-6"
              role="alert"
            >
              <p className="mb-3 text-sm font-medium text-rose-800">
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={() => runSearch(activeQuery || queryInput)}
                className="rounded-lg bg-rose-700 hover:bg-rose-600 px-4 py-1.5 text-xs font-bold text-white transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {/* No Results */}
          {showNoResults && (
            <div
              className="mx-auto max-w-xl rounded-xl border border-line bg-panel p-8 text-center my-6"
              role="status"
            >
              <p className="text-base font-bold text-ink">
                No papers found
              </p>
              <p className="mt-1.5 text-xs text-muted">
                Try broadening your query, reducing the year filter, or removing category filters.
              </p>
            </div>
          )}

          {/* Results: Two-Column Workspace (Desktop) / Stacked (Mobile) */}
          {!isLoading && !errorMessage && results.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="mobile-tools lg:hidden" role="group" aria-label="Paper tools">
                <button onClick={() => {
                  if (!synthesisText && !isSynthesizing) void generateSynthesis();
                  document.getElementById("tools")?.scrollIntoView();
                }}>{isSynthesizing ? "Synthesizing…" : synthesisText ? "View synthesis" : "Synthesize"}</button>
                <button disabled={isComparing} onClick={() => {
                  if (selectedForCompare.length >= 2) void generateComparison();
                  else document.getElementById("comparison-options")?.scrollIntoView();
                }}>Compare ({selectedForCompare.length}/4)</button>
                <button onClick={() => document.getElementById("papers")?.scrollIntoView()}>Papers ↑</button>
              </div>
              <section
                className="lg:col-span-8 flex flex-col gap-6"
                id="papers" aria-label="Search results list"
              >
                {/* Results Header */}
                <div className="flex flex-col gap-1 pb-3 border-b border-line">
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
                    Results for {activeQuery}
                  </h2>
                  <p className="text-xs sm:text-sm text-muted">
                    {results.length} {results.length === 1 ? "paper" : "papers"}
                    {rankingNote ? " · arXiv order" : " · Ranked by relevance"}
                    <button onClick={copySearchLink} className="ml-3 text-accent underline" aria-live="polite">{linkStatus}</button>
                  </p>
                </div>

                {/* Vertical Ranked Result List (Image 1 Specification) */}
                <div className="flex flex-col gap-6">
                  {results.map((paper, idx) => (
                    <PaperCard
                      key={paper.arxiv_id}
                      rankIndex={idx + 1}
                      paper={paper}
                      graphFull={selectedForGraph.length >= GRAPH_LIMIT}
                      compareFull={selectedForCompare.length >= 4}
                      inGraph={normalizedSelectedForGraph.includes(paper.arxiv_id)}
                      isSaved={savedIds.has(paper.arxiv_id)}
                      inCompare={selectedForCompare.includes(paper.arxiv_id)}
                      abstractExpanded={!!expandedAbstracts[paper.arxiv_id]}
                      summaryState={summaryById[paper.arxiv_id]}
                      onToggleAbstract={toggleAbstract}
                      onToggleGraph={toggleGraphSelection}
                      onToggleCompare={toggleComparePaper}
                      onToggleSaved={toggleSavedPaper}
                      onSummarize={summarizePaper}
                    />
                  ))}
                </div>
              </section>

              {/* Right Column: Sticky Rail (~1/3 width) with Synthesis & Compare */}
              <aside
                className="lg:col-span-4 flex flex-col gap-5 lg:sticky lg:top-4"
                id="tools" aria-label="Research context and tools"
              >
                {/* Card 1: Research synthesis */}
                <SynthesisPanel
                  activeQuery={activeQuery}
                  isSynthesizing={isSynthesizing}
                  isSynthesisComplete={isSynthesisComplete}
                  synthesisText={synthesisText}
                  synthesisError={synthesisError}
                  synthesisSources={synthesisSources}
                  synthesisValidation={synthesisValidation}
                  copyLabel={copyLabel}
                  selectedCompareCount={selectedForCompare.length}
                  isComparing={isComparing}
                  resultsLength={results.length}
                  onGenerateSynthesis={generateSynthesis}
                  onCancelSynthesis={cancelSynthesis}
                  onGenerateComparison={generateComparison}
                  onCopySynthesis={copySynthesis}
                />

                {/* Card 2: Compare papers */}
                <div
                  className="rounded-xl border border-line bg-panel p-5 shadow-sm flex flex-col gap-3"
                  id="comparison-options" aria-label="Paper comparison selector"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-ink">
                      Compare papers{" "}
                      <span className="text-xs font-mono font-normal text-muted">
                        {selectedForCompare.length}/4
                      </span>
                    </h3>
                    {selectedForCompare.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedForCompare([])}
                        className="text-xs text-muted hover:text-ink"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {selectedForCompare.length === 0 ? (
                    <p className="text-xs text-muted leading-relaxed">
                      Select 2 to 4 papers using the &ldquo;Compare&rdquo; button on any paper to analyze methodology and findings side-by-side.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedForCompare.map((id) => {
                        const p = results.find((r) => r.arxiv_id === id);
                        return (
                          <div
                            key={id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-line bg-wash px-3 py-2 text-xs"
                          >
                            <span className="font-medium text-ink line-clamp-1 flex-1">
                              {p?.title || id}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleComparePaper(id)}
                              className="text-muted hover:text-ink p-0.5"
                              aria-label={`Remove ${p?.title || id} from compare`}
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => generateComparison()}
                    disabled={isComparing || selectedForCompare.length < 2}
                    aria-label="Compare selected papers"
                    className="w-full mt-1 rounded-lg bg-accent py-2 text-xs font-bold text-paper transition-colors hover:bg-deep disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {isComparing
                      ? "Generating comparison…"
                      : selectedForCompare.length >= 2
                      ? `Compare (${selectedForCompare.length})`
                      : "Compare"}
                  </button>
                </div>
              </aside>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
