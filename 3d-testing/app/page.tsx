"use client";

import { useState } from "react";
import WorldCanvas from "@/components/WorldCanvas";
import AgentChatDemo from "@/components/AgentChatDemo";

const agents = [
  { id: "market", number: "01", name: "Market Intelligence", role: "Market Analyst", detail: "Market context, price action, and key levels.", brief: "Monitors market conditions and turns price behaviour into a clear daily briefing.", status: "READY" },
  { id: "research", number: "02", name: "Research", role: "Research Analyst", detail: "Macro themes, assets, and market structure.", brief: "Connects macro events, cross-asset themes, and structural market changes.", status: "READY" },
  { id: "strategy", number: "03", name: "Strategy", role: "Strategy Assistant", detail: "Trading systems, setups, and execution.", brief: "Helps organise a trading plan, scenario map, and execution checklist.", status: "PROTOTYPE" },
  { id: "risk", number: "04", name: "Risk Management", role: "Risk Manager", detail: "Capital protection and trading discipline.", brief: "Reviews position risk, exposure, and process discipline before execution.", status: "PROTOTYPE" },
  { id: "education", number: "05", name: "Education", role: "Trading Educator", detail: "Learn, analyze, grow.", brief: "Explains trading concepts and helps structure a learning path.", status: "PROTOTYPE" },
  { id: "lounge", number: "06", name: "Trading Lounge", role: "Community Host", detail: "Ideas, discussion, and community.", brief: "A future meeting point for member discussions and shared ideas.", status: "PLANNED" },
];

export default function HomePage() {
  const [activeAgent, setActiveAgent] = useState<(typeof agents)[number] | null>(null);

  return (
    <main className="world-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Golden Break home">
          <span className="brand-mark">GB</span>
          <span className="brand-copy"><strong>GOLDEN BREAK</strong><small>CAPITAL · DIGITAL WORLD</small></span>
        </a>
        <div className="topbar-right">
          <span className="system-status"><i /> SYSTEM ONLINE</span>
          <span className="edition">EXPERIENCE / 002</span>
        </div>
      </header>

      <section className="hero-grid">
        <div className="hero-copy">
          <p className="eyebrow"><span /> THE NEXT DIMENSION OF TRADING</p>
          <h1>Enter the<br /><em>Trading World.</em></h1>
          <p className="hero-description">A connected environment for market intelligence, research, strategy, and the people building a better trading process.</p>
          <div className="hero-actions">
            <a className="primary-action" href="#world">EXPLORE THE WORLD <span>↗</span></a>
            <span className="micro-note">INTERACTIVE ENVIRONMENT · PROTOTYPE 02</span>
          </div>
          <div className="hero-meta">
            <div><strong>06</strong><span>DESTINATIONS</span></div>
            <div><strong>06</strong><span>AGENT PROFILES</span></div>
            <div><strong>01</strong><span>CONNECTED WORLD</span></div>
          </div>
        </div>

        <div className="scene-frame" id="world">
          <div className="scene-topline"><span>WORLD OVERVIEW · SELECT A WORKSTATION</span><span>GB / 3D-002</span></div>
          <WorldCanvas focusAgent={activeAgent?.id ?? null} onSelect={(id) => setActiveAgent(agents.find((agent) => agent.id === id) ?? null)} />
          <div className="scene-caption"><span>01 — CENTRAL COMMAND</span><span>DRAG TO ROTATE · SCROLL TO ZOOM · SELECT A ZONE TO FOCUS</span></div>
          <div className="scene-crosshair">+</div>
          {activeAgent && (
            <aside className="agent-panel" aria-live="polite">
              <button className="agent-close" onClick={() => setActiveAgent(null)} aria-label="Close agent panel">×</button>
              <p className="eyebrow">GOLDEN BREAK AGENT / {activeAgent.number}</p>
              <span className="agent-status"><i /> {activeAgent.status}</span>
              <h3>{activeAgent.name}</h3>
              <p className="agent-role">{activeAgent.role}</p>
              <p className="agent-brief">{activeAgent.brief}</p>
              <AgentChatDemo key={activeAgent.id} agentName={activeAgent.name} />
              <div className="agent-panel-foot"><span>INTERACTION PREVIEW</span><span>AI CONNECTION NOT ENABLED</span></div>
            </aside>
          )}
        </div>
      </section>

      <section className="destinations">
        <div className="section-heading">
          <div><p className="eyebrow">THE ENVIRONMENT</p><h2>Meet your <em>specialists.</em></h2></div>
          <p>Select a workstation in the 3D room or choose a specialist below.<br />Agent profiles are interactive prototypes; AI services are not connected yet.</p>
        </div>
        <div className="area-grid">
          {agents.map((agent) => (
            <button className={`area-card ${activeAgent?.id === agent.id ? "is-active" : ""}`} key={agent.id} onClick={() => setActiveAgent(agent)} aria-pressed={activeAgent?.id === agent.id}>
              <span className="area-number">{agent.number} <small> / {agent.status}</small></span>
              <div><h3>{agent.name}</h3><p>{agent.detail}</p></div>
              <span className="area-arrow">↗</span>
            </button>
          ))}
        </div>
      </section>

      <footer className="footer">
        <span>GOLDEN BREAK CAPITAL</span>
        <span>INDEPENDENT 3D EXPERIENCE · NOT CONNECTED TO THE MAIN WEBSITE</span>
        <span>BUILD 0.2.0</span>
      </footer>
    </main>
  );
}
