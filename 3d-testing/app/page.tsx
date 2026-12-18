import WorldCanvas from "@/components/WorldCanvas";

const areas = [
  { number: "01", name: "Market Intelligence", detail: "Live market context & analysis" },
  { number: "02", name: "Research", detail: "Macro, assets & market structure" },
  { number: "03", name: "Strategy", detail: "Trading systems & execution" },
  { number: "04", name: "Risk Management", detail: "Capital protection & discipline" },
  { number: "05", name: "Education", detail: "Learn, analyze, grow" },
  { number: "06", name: "Trading Lounge", detail: "Ideas & community" },
];

export default function HomePage() {
  return (
    <main className="world-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Golden Break home">
          <span className="brand-mark">GB</span>
          <span className="brand-copy">
            <strong>GOLDEN BREAK</strong>
            <small>CAPITAL · DIGITAL WORLD</small>
          </span>
        </a>
        <div className="topbar-right">
          <span className="system-status"><i /> SYSTEM ONLINE</span>
          <span className="edition">EXPERIENCE / 001</span>
        </div>
      </header>

      <section className="hero-grid">
        <div className="hero-copy">
          <p className="eyebrow"><span /> THE NEXT DIMENSION OF TRADING</p>
          <h1>Enter the<br /><em>Trading World.</em></h1>
          <p className="hero-description">
            A connected environment for market intelligence, research, strategy,
            and the people building a better trading process.
          </p>
          <div className="hero-actions">
            <a className="primary-action" href="#world">EXPLORE THE WORLD <span>↗</span></a>
            <span className="micro-note">INTERACTIVE ENVIRONMENT · PROTOTYPE 01</span>
          </div>
          <div className="hero-meta">
            <div><strong>06</strong><span>DESTINATIONS</span></div>
            <div><strong>01</strong><span>CONNECTED WORLD</span></div>
            <div><strong>∞</strong><span>ROOM TO GROW</span></div>
          </div>
        </div>

        <div className="scene-frame" id="world">
          <div className="scene-topline"><span>WORLD OVERVIEW</span><span>GB / 3D-001</span></div>
          <WorldCanvas />
          <div className="scene-caption">
            <span>01 — CENTRAL COMMAND</span>
            <span>SCENE PREVIEW</span>
          </div>
          <div className="scene-crosshair">+</div>
        </div>
      </section>

      <section className="destinations">
        <div className="section-heading">
          <div><p className="eyebrow">THE ENVIRONMENT</p><h2>Choose your <em>destination.</em></h2></div>
          <p>Six dedicated spaces. One connected ecosystem.<br />The doors will become interactive as development progresses.</p>
        </div>
        <div className="area-grid">
          {areas.map((area) => (
            <article className="area-card" key={area.number}>
              <span className="area-number">{area.number}</span>
              <div><h3>{area.name}</h3><p>{area.detail}</p></div>
              <span className="area-arrow">↗</span>
            </article>
          ))}
        </div>
      </section>

      <footer className="footer">
        <span>GOLDEN BREAK CAPITAL</span>
        <span>INDEPENDENT 3D EXPERIENCE · NOT CONNECTED TO THE MAIN WEBSITE</span>
        <span>BUILD 0.1.0</span>
      </footer>
    </main>
  );
}
