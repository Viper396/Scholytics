import React from "react";

const topics = [
  ["Language models", "LLM reasoning", "#ff996d"],
  ["Computer vision", "Efficient vision transformers", "#b5c6fc"],
  ["Information retrieval", "Retrieval-augmented generation", "#b2d9bb"],
  ["Robotics", "Robot motion planning", "#efd688"],
  ["Machine learning", "Graph neural networks", "#d5bcea"],
  ["Generative models", "Diffusion models", "#a1d9de"],
] as const;

function Figure({ index }: { index: number }) {
  return (
    <svg viewBox="-80 -80 160 160" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3">
      {Array.from({ length: 25 }, (_, i) => {
        const t = i - 12;
        switch (index) {
          case 0: return <ellipse key={i} rx="72" ry="28" transform={`rotate(${i * 7.2})`} />;
          case 1: return <rect key={i} x="-51" y="-51" width="102" height="102" transform={`scale(${1 - i * .033}) rotate(${i * 5})`} />;
          case 2: return <ellipse key={i} rx="54" ry="20" cy={t * 4} transform="rotate(32)" />;
          case 3: return <ellipse key={i} rx="25" ry="46" cx={t * 3.8} transform={`rotate(${t * 5})`} />;
          case 4: return <path key={i} d={`M-72 ${t * 3} Q0 ${100 - i * 8} 72 ${t * 3} M${t * 3} -72 Q${100 - i * 8} 0 ${t * 3} 72`} />;
          default: return <circle key={i} r={68 - i * 2.4} cx={t * 1.1} cy={t * 1.5} />;
        }
      })}
    </svg>
  );
}

export default function TopicIndex({ onSearch }: { onSearch: (topic: string) => void }) {
  return (
    <section aria-labelledby="topics">
      <div className="index-heading">
        <h2 id="topics">Explore topics</h2>
        <span>Search arXiv in one click</span>
      </div>
      <div className="topics">
        {topics.map(([field, topic, color], index) => (
          <button key={topic} style={{ "--tint": color, "--order": index } as React.CSSProperties} onClick={() => onSearch(topic)}>
            <small>0{index + 1} / {field}</small>
            <strong>{topic}</strong>
            <span aria-hidden="true">↗</span>
            <Figure index={index} />
          </button>
        ))}
      </div>
    </section>
  );
}
