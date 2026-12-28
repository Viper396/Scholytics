import React from "react";
import ReactMarkdown from "react-markdown";

export function formatModelBadge(model?: string): string {
  if (!model) return "Groq GPT-OSS";
  const m = model.toLowerCase();
  if (m.includes("gpt-oss-120b") || m.includes("120b")) return "Groq GPT-OSS 120B";
  if (m.includes("gpt-oss-20b") || m.includes("20b")) return "Groq GPT-OSS 20B";
  if (m.includes("gpt-oss")) return "Groq GPT-OSS";
  if (m.includes("llama-3.3-70b") || m.includes("70b")) return "Groq Llama 3.3 70B";
  if (m.includes("llama-3.1-8b") || m.includes("8b")) return "Groq Llama 3.1 8B";
  const clean = model.replace(/^openai\//i, "").replace(/^meta-llama\//i, "");
  return `Groq ${clean}`;
}

export default function PaperSummary({ text, model }: { text: string; model?: string }) {
  // Older responses sometimes concatenate all four labels in a single paragraph.
  const markdown = text.replace(
    /([.!?])\s+(?=\*\*(?:main contribution|methodology|key findings|relevance for students):?\*\*)/gi,
    "$1\n\n",
  );
  return (
    <div className="paper-summary space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-accent">AI Abstract Summary</h4>
        <span className="rounded border border-line bg-panel px-2 py-0.5 font-mono text-xs text-muted">
          {formatModelBadge(model)}
        </span>
      </div>
      <div className="synthesis-prose text-sm">
        <ReactMarkdown skipHtml disallowedElements={["img"]}>{markdown}</ReactMarkdown>
      </div>
      <p className="text-xs text-muted">Based on the title and abstract only.</p>
    </div>
  );
}
