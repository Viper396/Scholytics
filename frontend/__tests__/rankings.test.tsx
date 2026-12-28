import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import Explorer from "../app/rankings/Explorer";

it("switches metrics and exposes the labels behind a query ranking", () => {
  render(<Explorer />);
  expect(screen.getByText("0.9297")).toBeInTheDocument();
  expect(screen.getAllByRole("row")).toHaveLength(9);
  fireEvent.change(screen.getByLabelText("Evaluation metric"), { target: { value: "recall" } });
  expect(screen.getAllByText("0.9750")).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Research topic"), { target: { value: "0" } });
  fireEvent.click(screen.getByRole("button", { name: "Sort by BM25" }));
  expect(screen.getAllByRole("columnheader")[3]).toHaveAttribute("aria-sort", "ascending");
  const first = screen.getAllByRole("row")[1];
  expect(first).toHaveTextContent("Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks");
  fireEvent.click(first.querySelector("summary")!);
  expect(screen.getByText(/Original RAG paper/)).toBeVisible();
});
