"use client";

// The contact form the platform's contract looks for: one email field for the
// reply, one message field, a submit button and a status line. It posts to the
// site's own Worker, which keeps the message in D1 and answers.

import { useState } from "react";
import { label } from "../../lib/labels";

type State = "idle" | "sending" | "sent" | "error";

export function ContactForm({ t }: { t: unknown }) {
  const [state, setState] = useState<State>("idle");
  const [detail, setDetail] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setState("sending");
    setDetail("");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
          page: window.location.pathname,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (response.ok && body.ok !== false) {
        setState("sent");
        setDetail(label(t, "contactSent", "Message stored. We reply to the email you left."));
        form.reset();
      } else {
        setState("error");
        setDetail(
          body.error === "rate_limited"
            ? label(t, "contactRateLimited", "That is a few messages in a row. Wait a minute and send it again.")
            : label(t, "contactFailed", "The message was not stored. Try again in a moment."),
        );
      }
    } catch {
      setState("error");
      setDetail(label(t, "contactFailed", "The message was not stored. Try again in a moment."));
    }
  }

  const sending = state === "sending";

  return (
    <form className="ss-contact-form" data-shipsite-contact onSubmit={onSubmit} noValidate={false}>
      <div className="ss-contact-field">
        <label className="ss-contact-label" htmlFor="contact-email">
          {label(t, "contactEmail", "Your email")}
        </label>
        <input
          className="ss-contact-input"
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder={label(t, "contactEmailHint", "you@example.com")}
        />
      </div>

      <div className="ss-contact-field">
        <label className="ss-contact-label" htmlFor="contact-message">
          {label(t, "contactMessage", "Your message")}
        </label>
        <textarea
          className="ss-contact-textarea"
          id="contact-message"
          name="message"
          required
          placeholder={label(
            t,
            "contactMessageHint",
            "The score you tried, what the converter read, and what you expected instead.",
          )}
        />
      </div>

      <button className="ss-primary" type="submit" aria-busy={sending ? "true" : "false"}>
        {sending ? label(t, "contactSending", "Sending…") : label(t, "contactSend", "Send message")}
      </button>

      <p
        className="ss-contact-status"
        data-shipsite-status
        role="status"
        aria-live="polite"
        data-tone={state === "sent" ? "ok" : state === "error" ? "error" : undefined}
      >
        {detail}
      </p>
    </form>
  );
}
