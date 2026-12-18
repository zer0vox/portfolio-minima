import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight } from "lucide-react";
import { profile, projects } from "../data";
import { verify } from "./turnstile";
import "./contact.css";

type Kind = "contact" | "feedback";
const emptyDraft = { name: "", email: "", message: "", project: "" };

export default function ContactForm({ feedback }: { feedback?: { project: string } }) {
  const [kind, setKind] = useState<Kind>("contact");
  const [drafts, setDrafts] = useState({ contact: emptyDraft, feedback: emptyDraft });
  const [phase, setPhase] = useState<"ready" | "checking" | "sending" | "saved">("ready");
  const [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const widget = useRef<HTMLDivElement>(null);
  const active = useRef<AbortController>();
  const ids = useRef({ contact: "", feedback: "" });
  const draft = drafts[kind];
  const busy = phase === "checking" || phase === "sending";
  const isFeedback = kind === "feedback";

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!feedback) return;
    active.current?.abort();
    active.current = undefined;
    setKind("feedback");
    setError("");
    setPhase("ready");
    setDrafts(prev => ({ ...prev, feedback: { ...prev.feedback, project: feedback.project } }));
    ids.current.feedback = "";
    requestAnimationFrame(() => {
      form.current?.scrollIntoView({ block: "start" });
      form.current?.querySelector("select")?.focus({ preventScroll: true });
    });
  }, [feedback]);

  function update(field: keyof typeof draft, value: string) {
    ids.current[kind] = "";
    setDrafts(prev => ({ ...prev, [kind]: { ...prev[kind], [field]: value } }));
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || phase === "saved") return;
    if (!draft.message.trim()) {
      setError("Write a message before sending.");
      form.current?.querySelector("textarea")?.focus();
      return;
    }
    const website = new FormData(event.currentTarget).get("website");
    const controller = new AbortController();
    active.current = controller;
    let deadline = window.setTimeout(() => controller.abort(), 90000);
    setError("");
    setPhase("checking");
    try {
      const id = ids.current[kind] ||= crypto.randomUUID();
      const token = await verify(widget.current!, controller.signal);
      clearTimeout(deadline);
      deadline = window.setTimeout(() => controller.abort(), 15000);
      setPhase("sending");
      const response = await fetch("/api/messages", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, kind, ...draft, website, token }), signal: controller.signal,
      });
      if (response.ok && (await response.json()).saved === true) {
        ids.current[kind] = "";
        setDrafts(prev => ({ ...prev, [kind]: emptyDraft }));
        setPhase("saved");
        return;
      }
      setError(response.status === 429 ? "Too many messages. Try again in ten minutes."
        : response.status === 400 ? "Check your email address and message, then try again."
        : response.status === 403 ? "Verification expired. Please try again."
        : "I couldn’t confirm receipt. Try again or email me directly.");
      setPhase("ready");
    } catch {
      if (active.current !== controller) return;
      setPhase("ready");
      setError("I couldn’t confirm receipt. Try again or email me directly.");
    } finally {
      clearTimeout(deadline);
      if (active.current === controller) active.current = undefined;
    }
  }

  return (
    <form className="inbox" ref={form} onSubmit={submit} aria-label="Contact Sumip" method="post">
      <div className="inbox-modes" role="group" aria-label="Message type">
        {(["contact", "feedback"] as const).map(value => (
          <button key={value} type="button" aria-pressed={kind === value} disabled={busy}
            onClick={() => { setKind(value); setError(""); setPhase("ready"); }}>
            {value === "contact" ? "Message" : "Feedback"}
          </button>
        ))}
      </div>
      {phase === "saved" ? (
        <div className="inbox-saved" role="status">
          <p>{isFeedback ? "Thanks for the feedback." : "Thanks for writing."}</p>
          <p className="text-muted">Your {isFeedback ? "feedback" : "message"} was saved.</p>
          <button type="button" className="text-link mt-6" onClick={() => setPhase("ready")}>Write another</button>
        </div>
      ) : (
        <>
          <fieldset disabled={busy}>
            <input type="text" name="website" tabIndex={-1} autoComplete="off" hidden aria-hidden="true" />
            {isFeedback && <label>About
              <select value={draft.project} onChange={e => update("project", e.target.value)}>
                <option value="">This website</option>
                {projects.map(p => <option key={p.title}>{p.title}</option>)}
              </select>
            </label>}
            <div className="inbox-row">
              <label>Name <span>(optional)</span>
                <input value={draft.name} autoComplete="name" maxLength={80}
                  onChange={e => update("name", e.target.value)} />
              </label>
              <label>Email {isFeedback && <span>(optional)</span>}
                <input value={draft.email} autoComplete="email" type="email" required={!isFeedback} maxLength={254}
                  onChange={e => update("email", e.target.value)} />
              </label>
            </div>
            <label>{isFeedback ? "Your feedback" : "Your message"}
              <textarea rows={3} maxLength={2000} required value={draft.message}
                placeholder={isFeedback ? "What worked or could be better?" : "What would you like to discuss?"}
                onChange={e => update("message", e.target.value)} />
            </label>
          </fieldset>
          <div ref={widget} />
          {error && <p role="alert" className="inbox-error">{error} <a className="underline" href={`mailto:${profile.email}`}>{profile.email}</a></p>}
          <div className="inbox-end">
            <p>Saved privately for 90 days. Email copies may be kept longer.</p>
            <button className="text-link" type="submit" disabled={busy} aria-live="polite">
              {phase === "checking" ? "Verifying…" : phase === "sending" ? "Sending…" :
                isFeedback ? "Send feedback" : "Send message"} <ArrowUpRight aria-hidden="true" size={20} />
            </button>
          </div>
        </>
      )}
    </form>
  );
}
