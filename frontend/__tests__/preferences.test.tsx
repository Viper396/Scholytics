import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import ThemeToggle from "../components/ThemeToggle";
import { searchPapers } from "../app/searchPapers";

it("defaults to dark, persists light mode and toggles back", () => {
  document.documentElement.dataset.theme = "dark";
  const first = render(<ThemeToggle />);
  fireEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
  expect(localStorage.getItem("scholytics.theme")).toBe("light");
  expect(document.documentElement.dataset.theme).toBe("light");
  first.unmount();
  render(<ThemeToggle />);
  fireEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
  expect(localStorage.getItem("scholytics.theme")).toBe("dark");
});

describe("cold search", () => {
  const payload = { query: "vision", max_results: 10, filters: {} };
  beforeEach(() => {
    jest.useFakeTimers();
    global.fetch = jest.fn().mockResolvedValue({ status: 503, headers: new Headers({ "Retry-After": "5" }) });
  });
  afterEach(() => { jest.useRealTimers(); });

  it("waits for the requested interval and retries only once", async () => {
    const result = expect(searchPapers(payload, new AbortController().signal)).rejects.toThrow(/warming up/);
    await jest.advanceTimersByTimeAsync(4999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    await result;
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not replay an abandoned query", async () => {
    const controller = new AbortController();
    const result = searchPapers(payload, controller.signal);
    await jest.advanceTimersByTimeAsync(100);
    controller.abort();
    await expect(result).rejects.toMatchObject({ name: "AbortError" });
    expect(jest.getTimerCount()).toBe(0);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
