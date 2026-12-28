import Nav from "../../components/Nav";
import Explorer from "./Explorer";

export const metadata = {
  title: "Ranking explorer | Scholytics",
  description: "Compare dense retrieval, BM25 and reciprocal rank fusion on eight graded research queries.",
};

export default function Rankings() {
  return (
    <>
      <Nav selectedIds={[]} rankings />
      <main className="page-container py-6 sm:py-8">
        <Explorer />
      </main>
    </>
  );
}
