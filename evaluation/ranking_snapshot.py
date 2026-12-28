"""Run from the repo root with python -m evaluation.ranking_snapshot."""
import json
import sys
from pathlib import Path

from evaluation import metrics

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from services import bm25, embedder, fusion  # noqa: E402

OUTPUT = ROOT / "frontend" / "app" / "rankings" / "snapshot.json"


def evaluate(case, dense):
    """Replay the lexical and fusion stages using recorded dense scores."""
    index = bm25.BM25Index()
    pool = sorted(case["candidate_pool"], key=lambda p: p["arxiv_id"])
    for paper in pool:
        index.add_document(paper["arxiv_id"], document(paper))
    query = case["query"]
    keyword = index.search(query, top_k=len(pool))
    hybrid = fusion.reciprocal_rank_fusion(dense, keyword, k=10)
    labels = {item["arxiv_id"]: item for item in case["ground_truth"]}
    grades = {key: item["relevance"] for key, item in labels.items()}
    methods = {"dense": dense, "keyword": keyword, "hybrid": hybrid}
    rankings = {key: [row["id"] for row in rows] for key, rows in methods.items()}
    scores = {
        key: {
            "ndcg": metrics.ndcg_at_k(ids, grades, 5),
            "precision": metrics.precision_at_k(ids, grades, 5),
            "recall": metrics.recall_at_k(ids, grades, 5),
        }
        for key, ids in rankings.items()
    }
    papers = []
    for paper in pool:
        aid = paper["arxiv_id"]
        papers.append({
            "id": aid, "title": paper["title"], "grade": grades[aid],
            "note": labels[aid]["notes"],
            "ranks": {key: ids.index(aid) + 1 if aid in ids else None for key, ids in rankings.items()},
        })
    return {"domain": case["domain"], "query": query, "dense": dense,
            "scores": scores, "papers": papers}


def document(paper):
    return f"{paper['title']}. {paper['abstract']}".strip()


def run():
    dataset = json.loads((ROOT / "evaluation/dataset.json").read_text(encoding="utf-8"))
    cases = []
    for case in dataset["queries"]:
        pool = sorted(case["candidate_pool"], key=lambda p: p["arxiv_id"])
        query, *vectors = embedder.embed_texts([case["query"], *map(document, pool)])
        if embedder.is_using_hash_fallback():
            raise RuntimeError("The benchmark requires semantic embeddings.")
        dense = [
            {"id": paper["arxiv_id"], "score": sum(x * y for x, y in zip(query, vec, strict=True))}
            for paper, vec in zip(pool, vectors, strict=True)
        ]
        dense.sort(key=lambda item: (-item["score"], item["id"]))
        cases.append(evaluate(case, dense))
    data = {"model": embedder.get_status()["model"], "cases": cases}
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    run()
