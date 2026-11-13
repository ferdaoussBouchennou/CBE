import './DashboardAnalytics.css';

function BarChart({ title, subtitle, comparison, items, emptyLabel, loading }) {
  const max = Math.max(1, ...items.map((item) => item.count));
  return (
    <section className="dashboard-chart-card">
      <header className="dashboard-chart-heading"><div><h2>{title}</h2><p>{subtitle}</p>{comparison && <small className="dashboard-chart-comparison">{comparison}</small>}</div></header>
      {loading ? <p className="dashboard-chart-empty">Chargement des données…</p> : items.length ? <div className="dashboard-bar-chart" role="img" aria-label={title}>
        {items.map((item) => <div className="dashboard-bar-column" key={item.label} title={`${item.label} : ${item.count}`}>
          <strong>{item.count}</strong>
          <span className={`dashboard-bar dashboard-bar--${item.tone || 'blue'}`} style={{ height: `${Math.max(6, (item.count / max) * 100)}%` }} />
          <small>{item.label}</small>
        </div>)}
      </div> : <p className="dashboard-chart-empty">{emptyLabel}</p>}
    </section>
  );
}

function DistributionCard({ title, subtitle, items, emptyLabel, loading }) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  return (
    <section className="dashboard-chart-card">
      <header className="dashboard-chart-heading"><div><h2>{title}</h2><p>{subtitle}</p></div>{!loading && <strong>{total}</strong>}</header>
      {loading ? <p className="dashboard-chart-empty">Chargement des données…</p> : total ? <div className="dashboard-distribution-list">{items.map((item) => <div className="dashboard-distribution-row" key={item.label}>
        <div><span>{item.label}</span><strong>{item.count}</strong></div>
        <div className="dashboard-distribution-track"><span className={`dashboard-distribution-fill dashboard-bar--${item.tone || 'blue'}`} style={{ width: `${(item.count / total) * 100}%` }} /></div>
      </div>)}</div> : <p className="dashboard-chart-empty">{emptyLabel}</p>}
    </section>
  );
}

export default function DashboardAnalytics({ metrics, trend, distributions, priorities, onOpenProject, loading = false, emptyLabel = 'Aucune donnée disponible pour le moment.' }) {
  return <section className="dashboard-analytics" aria-label="Indicateurs du portefeuille">
    <div className="dashboard-metric-grid">{metrics.map((metric) => <article className={`dashboard-metric-card dashboard-metric-card--${metric.tone || 'blue'}`} key={metric.label}>
      <span>{metric.label}</span><strong>{loading ? '…' : metric.value}</strong><small>{loading ? 'Chargement…' : metric.detail}</small>
    </article>)}</div>
    <div className="dashboard-analytics-grid">
      <BarChart title={trend.title} subtitle={trend.subtitle} comparison={trend.comparison} items={trend.items} emptyLabel={emptyLabel} loading={loading}/>
      {distributions.map((distribution) => <DistributionCard key={distribution.title} title={distribution.title} subtitle={distribution.subtitle} items={distribution.items} emptyLabel={emptyLabel} loading={loading}/>)}
    </div>
    <section className="dashboard-priority-card">
      <header className="dashboard-chart-heading"><div><h2>{priorities.title}</h2><p>{priorities.subtitle}</p></div>{!loading && <strong>{priorities.items.length}</strong>}</header>
      {loading ? <p className="dashboard-chart-empty">Chargement des données…</p> : priorities.items.length ? <div className="dashboard-priority-list">{priorities.items.map((item) => <button type="button" className={`dashboard-priority-item dashboard-priority-item--${item.tone}`} key={item.key} onClick={() => onOpenProject?.(item.projectId)}>
        <span><strong>{item.title}</strong><small>{item.detail}</small></span><b aria-hidden="true">›</b>
      </button>)}</div> : <p className="dashboard-chart-empty">{priorities.emptyLabel || 'Aucun élément urgent.'}</p>}
    </section>
  </section>;
}
