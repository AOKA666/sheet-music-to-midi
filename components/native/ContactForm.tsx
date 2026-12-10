"use client";

import { useState } from "react";
import type { UiStrings } from "../../lib/ui-strings";

type Status = { tone: "ok" | "bad"; text: string } | null;

export function ContactForm({ t }: { t: UiStrings }) {
  const [status, setStatus] = useState<Status>(null);
  const [sending, setSending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setSending(true);
    setStatus(null);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
          page: typeof window === "undefined" ? "" : window.location.pathname,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { stored?: boolean };
      if (res.ok && body.stored) {
        setStatus({ tone: "ok", text: t.contactStored });
        form.reset();
      } else {
        setStatus({ tone: "bad", text: t.contactFailed });
      }
    } catch {
      setStatus({ tone: "bad", text: t.contactFailed });
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="ss-form" data-shipsite-contact onSubmit={onSubmit}>
      <h2 className="ss-form-title">{t.formTitle}</h2>
      <div className="ss-field">
        <label className="ss-field-label" htmlFor="contact-email">
          {t.contactEmail}
        </label>
        <div className="ss-field-control">
          <input id="contact-email" name="email" type="email" required autoComplete="email" />
        </div>
        <p className="ss-field-hint">{t.contactEmailHint}</p>
      </div>
      <div className="ss-field">
        <label className="ss-field-label" htmlFor="contact-message">
          {t.contactMessage}
        </label>
        <textarea
          id="contact-message"
          name="message"
          required
          minLength={10}
          placeholder={t.contactMessageHint}
        />
      </div>
      <button className="ss-primary ss-form-send" type="submit" aria-busy={sending}>
        {sending ? t.contactSending : t.contactSend}
      </button>
      <p className="ss-status" data-tone={status?.tone} data-shipsite-status role="status" aria-live="polite">
        {status?.text ?? ""}
      </p>
      <p className="ss-form-note">{t.formNote}</p>
    </form>
  );
}
