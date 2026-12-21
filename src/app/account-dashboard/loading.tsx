function TradingToolLoading() {
  return (
    <section className="gb-tool-loading" aria-label="Memuat alat trading" aria-busy="true">
      <div className="gb-tool-loading-head">
        <div className="gb-skeleton gb-skeleton-kicker" />
        <div className="gb-skeleton gb-skeleton-title" />
        <div className="gb-skeleton gb-skeleton-copy" />
      </div>
      <div className="gb-tool-loading-stats">
        {Array.from({ length: 4 }, (_, i) => <div className="gb-tool-loading-card" key={i}><i /><b /><span /></div>)}
      </div>
      <div className="gb-tool-loading-main">
        <div className="gb-tool-loading-chart"><div className="gb-skeleton gb-skeleton-wide" /><div className="gb-skeleton gb-skeleton-chart" /></div>
        <div className="gb-tool-loading-side"><div className="gb-skeleton gb-skeleton-wide" /><div className="gb-skeleton gb-skeleton-row" /><div className="gb-skeleton gb-skeleton-row" /><div className="gb-skeleton gb-skeleton-row" /></div>
      </div>
      <div className="gb-tool-loading-footer"><div className="gb-skeleton gb-skeleton-wide" /><div className="gb-skeleton gb-skeleton-row" /></div>
      <p>Menyiapkan workspace dan memuat data…</p>
    </section>
  );
}
export default TradingToolLoading;
