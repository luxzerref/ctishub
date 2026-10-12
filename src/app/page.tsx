export default function HomePage() {
  return (
    <main className="page-shell">
      <section className="landing-card" aria-labelledby="ctis-title">
        <p className="eyebrow">CTIS HUB / LOCAL DEVELOPMENT</p>
        <h1 id="ctis-title">CTIS Hub</h1>
        <p className="lede">
          Environment bootstrap is ready for local development. This is a DEMO entry point and
          does not provide access to internal CTIS data.
        </p>
        <div className="status-row" role="status">
          <span aria-hidden="true" className="status-dot" />
          <span>DEMO MODE · BUSINESS MODULES NOT ENABLED</span>
        </div>
      </section>
    </main>
  );
}
