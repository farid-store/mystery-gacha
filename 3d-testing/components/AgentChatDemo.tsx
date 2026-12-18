"use client";

import { useState } from "react";
import type { FormEvent } from "react";

type Message = { role: "user" | "agent"; text: string };

const replies: Record<string, string> = {
  "Market Intelligence": "Demo briefing: identify the higher-timeframe direction first, mark the nearest meaningful support/resistance, then wait for a clear price-action confirmation. This is sample content, not live market analysis.",
  "Research": "Research workflow: define the event, check its source and date, map the affected assets, then separate confirmed facts from market speculation. This is a local demonstration.",
  "Strategy": "Strategy workflow: write the setup conditions, invalidation level, entry trigger, and target before execution. If one condition is missing, keep the plan on watch rather than forcing a trade.",
  "Risk Management": "Risk review: calculate the cash risk before choosing position size, define the invalidation point, and check total exposure. Never increase risk just to recover a previous loss.",
  "Education": "Learning path: understand market structure, practise reading candles, define one repeatable setup, then journal a meaningful sample of trades before changing the rules.",
  "Trading Lounge": "Welcome to the lounge preview. Community discussions, member profiles, and shared trade reviews are planned features; this panel currently runs locally only.",
};

export default function AgentChatDemo({ agentName }: { agentName: string }) {
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setMessages((current) => [...current, { role: "user", text }]);
    setDraft("");
    setBusy(true);
    window.setTimeout(() => {
      setMessages((current) => [...current, { role: "agent", text: replies[agentName] ?? "This is a local prototype. AI is not connected yet." }]);
      setBusy(false);
    }, 350);
  }

  return (
    <div className="agent-chat">
      <div className="chat-heading"><span>LOCAL CONVERSATION PREVIEW</span><span>DEMO ONLY</span></div>
      <div className="chat-messages" aria-live="polite">
        {messages.length === 0 ? (
          <p className="chat-empty">Ask {agentName} a question to preview the interaction.</p>
        ) : messages.map((message, index) => (
          <div className={`chat-message ${message.role}`} key={index}>
            <span>{message.role === "user" ? "YOU" : "AGENT · SAMPLE"}</span>
            <p>{message.text}</p>
          </div>
        ))}
        {busy && <p className="chat-typing">Preparing demo response…</p>}
      </div>
      <form className="chat-form" onSubmit={sendMessage}>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message…" aria-label="Write a message" maxLength={300} />
        <button type="submit" disabled={!draft.trim() || busy} aria-label="Send message">↗</button>
      </form>
      <p className="chat-disclaimer">Responses are fixed examples. No AI service, account, or live market data is connected.</p>
    </div>
  );
}
