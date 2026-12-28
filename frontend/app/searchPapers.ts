type SearchRequest = {
  query: string;
  max_results: number;
  filters: { date_from?: string; categories?: string[] };
};

function waitForStartup(delay: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, delay);
    function cancel() {
      window.clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

async function fetchWithStartupRetry(payload: SearchRequest, signal: AbortSignal) {
  const request = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  };
  // Retry once only when the backend explicitly signals a short warm-up.
  const response = await fetch("/api/search", request);
  if (response.status !== 503) return response;
  const seconds = Number(response.headers?.get("Retry-After"));
  if (!(seconds > 0 && seconds <= 10)) return response;
  await waitForStartup(seconds * 1000, signal);
  return fetch("/api/search", request);
}

export async function searchPapers(payload: SearchRequest, signal: AbortSignal) {
  const response = await fetchWithStartupRetry(payload, signal);
  if (!response.ok) {
    if (response.status === 503 && response.headers?.get("Retry-After")) {
      throw new Error("Search is warming up. Retry in a few seconds.");
    }
    if (response.status === 503 || response.status === 504 || response.status === 502) {
      throw new Error("Search is temporarily unavailable. Please try again shortly.");
    }
    let errorDetail = "Search request failed.";
    try {
      const errData = await response.json();
      if (errData?.detail) {
        errorDetail =
          typeof errData.detail === "string"
            ? errData.detail
            : JSON.stringify(errData.detail);
      }
    } catch {}
    throw new Error(errorDetail);
  }
  return response;
}
