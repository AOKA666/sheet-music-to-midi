"use client";

// This week's real results, read from the site's own Worker (/api/stats/results,
// a count of the completed readings the measurement kit recorded in the last
// seven days). Nothing here is written by hand: a site with no reading this week
// says so, and a site whose counter does not answer shows no number at all.
import { useEffect, useState } from "react";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";

type State = { status: "loading" | "ready" | "unavailable"; results: number | null };

export function ResultsCount({ t, days = 7 }: { t: UiStrings; days?: number }) {
  const [state, setState] = useState<State>({ status: "loading", results: null });

  useEffect(() => {
    let live = true;
    const stop = setTimeout(() => {
      if (live) setState((now) => (now.status === "loading" ? { status: "unavailable", results: null } : now));
    }, 8000);
    fetch(`/api/stats/results?days=${days}`, { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((body: { results?: unknown } | null) => {
        if (!live) return;
        const results = body && typeof body.results === "number" ? body.results : null;
        setState(results === null ? { status: "unavailable", results: null } : { status: "ready", results });
      })
      .catch(() => {
        if (live) setState({ status: "unavailable", results: null });
      })
      .finally(() => clearTimeout(stop));
    return () => {
      live = false;
      clearTimeout(stop);
    };
  }, [days]);

  if (state.status === "loading") {
    return (
      <p className="ss-plans-note" data-results-count-state="loading">
        {t.resultsWeekLoading}
      </p>
    );
  }
  if (state.status !== "ready" || state.results === null) return null;

  const count = state.results;
  const text =
    count === 0
      ? t.resultsWeekNone
      : formatMessage(count === 1 ? t.resultsWeekOne : t.resultsWeekMany, { count: String(count) });

  return (
    <p className="ss-plans-note" data-results-count={count} data-results-days={days}>
      {text}
    </p>
  );
}
