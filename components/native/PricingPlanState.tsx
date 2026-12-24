"use client";

// The pricing page's live plan state: the data-shipsite-plan marker the chrome
// contract checks, and the checkout's return notices (?payment=success /
// ?payment=error). The server renders the free state; this component replaces
// it once /api/pay/plan answers for the buyer's own session, so a returning
// buyer sees their plan and remaining pages without signing in again.

import { useEffect, useState } from "react";
import { track } from "../../lib/shipsite-events";
import { formatMessage } from "../../lib/ui-strings";
import { planDisplayName } from "../../lib/pricing";

export type PlanStateCopy = {
  freeLine: string;
  paidPackLine: string;
  paidSubLine: string;
  payOkTitle: string;
  payOkBody: string;
  payOkCta: string;
  payErrTitle: string;
  payErrBody: string;
  payErrCta: string;
};

type PlanPayload = {
  paid?: boolean;
  plan?: string;
  pages_remaining?: number;
  pack_pages_remaining?: number;
};

type Notice = { kind: "success" | "error"; plan: string } | null;

export function PlanState({ copy }: { copy: PlanStateCopy }) {
  const [plan, setPlan] = useState<PlanPayload | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    track("price_view", { where: "pricing_page" });
    const params = new URLSearchParams(window.location.search);
    const payment = params.get("payment");
    const planId = params.get("plan") ?? "";
    if ((payment === "success" || payment === "error") && planId) {
      setNotice({ kind: payment === "success" ? "success" : "error", plan: planId });
    }
    let alive = true;
    fetch("/api/pay/plan", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PlanPayload | null) => {
        if (alive && data) setPlan(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const paid = plan?.paid === true;
  const planId = plan?.plan ?? "free";
  const pages = plan?.pack_pages_remaining ?? plan?.pages_remaining ?? 0;
  const markerText = !paid
    ? copy.freeLine
    : planId === "boost-pack"
      ? formatMessage(copy.paidPackLine, { pages })
      : formatMessage(copy.paidSubLine, { plan: planDisplayName(planId), pages });

  return (
    <>
      {notice?.kind === "success" ? (
        <div className="ss-pay-note ss-pay-note--ok" data-payment-state="success">
          <p className="ss-pay-note-title">
            {formatMessage(copy.payOkTitle, { plan: planDisplayName(notice.plan) })}
          </p>
          <p className="ss-pay-note-body">{copy.payOkBody}</p>
          <a className="ss-pay-note-cta ss-primary" href="/" data-shipsite-cta data-shipsite-moment="post_purchase">
            {copy.payOkCta}
          </a>
        </div>
      ) : null}
      {notice?.kind === "error" ? (
        <div className="ss-pay-note ss-pay-note--err" data-payment-state="error" role="alert">
          <p className="ss-pay-note-title">{copy.payErrTitle}</p>
          <p className="ss-pay-note-body">{copy.payErrBody}</p>
          <a
            className="ss-pay-note-cta ss-secondary"
            href={`/api/pay/checkout?plan=${encodeURIComponent(notice.plan)}`}
          >
            {copy.payErrCta}
          </a>
        </div>
      ) : null}
      <p className="ss-plan-state" data-shipsite-plan={planId} data-paid={paid ? "true" : undefined}>
        {markerText}
      </p>
    </>
  );
}
