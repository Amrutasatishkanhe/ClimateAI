import { useEffect, useMemo, useState } from "react";
import {
  Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from "recharts";
import {
  Activity, CalendarDays, CheckCircle2, CloudSun, Database, Download,
  Gauge, LayoutDashboard, Menu, RefreshCw, Thermometer, TrendingUp,
  Wind, X
} from "lucide-react";
import "./App.css";

const API = "http://127.0.0.1:8001";

const navigation = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Forecasting", icon: TrendingUp },
  { name: "Historical Data", icon: Database }
];

const getArray = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.history)) return data.history;
  if (Array.isArray(data?.forecast)) return data.forecast;
  if (Array.isArray(data?.forecasts)) return data.forecasts;
  return [];
};

const getTemperature = (item) => Number(
  item?.mean_temperature ?? item?.mean_temp ?? item?.temperature ??
  item?.predicted_temperature ?? item?.predicted_temp ?? item?.forecast ??
  item?.prediction ?? item?.y
);

const formatMonth = (value) => {
  if (!value) return "—";
  const date = new Date(`${value}-01T00:00:00`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("en", { month: "short", year: "numeric" });
};

const fmt = (value) =>
  Number.isFinite(Number(value)) ? Number(value).toFixed(2) : "—";

function Stat({ icon: Icon, label, value, note, tone = "blue" }) {
  return (
    <article className={`stat-card tone-${tone}`}>
      <div className="stat-topline">
        <span className="stat-label">{label}</span>
        <span className="stat-icon"><Icon size={19} /></span>
      </div>
      <strong className="stat-value">{value}</strong>
      <span className="stat-detail">{note}</span>
    </article>
  );
}

function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload ?? {};

  return (
    <div className="chart-tooltip">
      <strong>{formatMonth(label)}</strong>
      {row.temperature != null && (
        <span>Temperature <b>{fmt(row.temperature)} °C</b></span>
      )}
      {row.actualTemperature != null && (
        <span>Historical <b>{fmt(row.actualTemperature)} °C</b></span>
      )}
      {row.predictedTemperature != null && (
        <span>Predicted <b>{fmt(row.predictedTemperature)} °C</b></span>
      )}
      {row.lower != null && row.upper != null && (
        <span>Confidence range <b>{fmt(row.lower)}–{fmt(row.upper)} °C</b></span>
      )}
    </div>
  );
}

function TrendChart({ data, height = 320, color = "#20aeb8", showBand = false }) {
  const hasSeparateLines = data.some(
    item => item.actualTemperature != null || item.predictedTemperature != null
  );

  return (
    <div className="chart-frame" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 12, right: 12, left: -12, bottom: 4 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.20} />
              <stop offset="100%" stopColor={color} stopOpacity={0.015} />
            </linearGradient>
            <linearGradient id="confidenceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8879ed" stopOpacity={0.30} />
              <stop offset="100%" stopColor="#8879ed" stopOpacity={0.08} />
            </linearGradient>
          </defs>

          <CartesianGrid stroke="#e9eef6" strokeDasharray="3 5" vertical={false} />
          <XAxis
            dataKey="month"
            tickFormatter={formatMonth}
            tick={{ fill: "#8290a5", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            minTickGap={30}
          />
          <YAxis
            tick={{ fill: "#8290a5", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={42}
            domain={[25, 31]}
            ticks={[25, 26, 27, 28, 29, 30, 31]}
            interval={0}
          />
          <Tooltip content={<ChartTip />} />

          {showBand && (
            <>
              <Area
                dataKey="lowerBase"
                stackId="confidence"
                stroke="none"
                fill="transparent"
                connectNulls={false}
                isAnimationActive={false}
              />
              <Area
                dataKey="bandHeight"
                stackId="confidence"
                stroke="none"
                fill="url(#confidenceFill)"
                connectNulls={false}
                isAnimationActive={false}
              />
            </>
          )}

          {hasSeparateLines ? (
            <>
              <Line
                dataKey="actualTemperature"
                name="Historical"
                type="monotone"
                stroke="#20aeb8"
                strokeWidth={2.8}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                dataKey="predictedTemperature"
                name="Predicted"
                type="monotone"
                stroke="#7969e8"
                strokeWidth={2.8}
                dot={{ r: 3, fill: "#7969e8" }}
                activeDot={{ r: 5, strokeWidth: 0 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </>
          ) : (
            <>
              <Area
                dataKey="temperature"
                type="monotone"
                stroke="none"
                fill="url(#trendFill)"
                isAnimationActive={false}
              />
              <Line
                dataKey="temperature"
                name="Temperature"
                type="monotone"
                stroke={color}
                strokeWidth={2.8}
                dot={showBand ? { r: 3, fill: color } : false}
                activeDot={{ r: 5, strokeWidth: 0 }}
                connectNulls
                isAnimationActive={false}
              />
            </>
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function App() {
  const [history, setHistory] = useState([]);
  const [forecast, setForecast] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [activePage, setActivePage] = useState("Dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Historical Data explorer controls
  const [historySearch, setHistorySearch] = useState("");
  const [minTemperature, setMinTemperature] = useState("");
  const [maxTemperature, setMaxTemperature] = useState("");
  const [historySort, setHistorySort] = useState("newest");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(10);

  const loadDashboard = async () => {
    setRefreshing(true);
    setError("");
    try {
      const [historyRes, forecastRes, metricsRes] = await Promise.all([
        fetch(`${API}/api/history`),
        fetch(`${API}/api/forecast?steps=12`),
        fetch(`${API}/api/metrics`)
      ]);

      if (!historyRes.ok || !forecastRes.ok || !metricsRes.ok) {
        throw new Error("Unable to load dashboard data from API.");
      }

      const [historyData, forecastData, metricsData] = await Promise.all([
        historyRes.json(), forecastRes.json(), metricsRes.json()
      ]);

      setHistory(getArray(historyData));
      setForecast(getArray(forecastData));
      setMetrics(metricsData);
    } catch (err) {
      setError(`${err.message} Check that the Python backend is running.`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const latest = history.length ? history[history.length - 1] : null;
  const latestTemp = latest ? getTemperature(latest) : NaN;

  const chartHistory = useMemo(
    () => history.slice(-60).map(item => ({
      month: item.month ?? item.date,
      temperature: getTemperature(item)
    })),
    [history]
  );

  const chartForecast = useMemo(
    () => forecast.map(item => {
      const lower = Number(item.lower_ci);
      const upper = Number(item.upper_ci);
      return {
        month: item.month,
        temperature: Number(item.predicted_temperature),
        lower,
        upper,
        lowerBase: lower,
        bandHeight: Math.max(0, upper - lower)
      };
    }),
    [forecast]
  );

  const combinedChart = useMemo(() => [
    ...history.slice(-18).map(item => ({
      month: item.month ?? item.date,
      actualTemperature: getTemperature(item),
      predictedTemperature: null,
      lowerBase: null,
      bandHeight: null,
      lower: null,
      upper: null
    })),
    ...chartForecast.map(item => ({
      month: item.month,
      actualTemperature: null,
      predictedTemperature: item.temperature,
      lowerBase: item.lowerBase,
      bandHeight: item.bandHeight,
      lower: item.lower,
      upper: item.upper
    }))
  ], [history, chartForecast]);

  const forecastTemperatures = forecast
    .map(item => Number(item.predicted_temperature))
    .filter(Number.isFinite);

  const averageForecast = forecastTemperatures.length
    ? forecastTemperatures.reduce((sum, value) => sum + value, 0) / forecastTemperatures.length
    : NaN;

  const maximumForecast = forecastTemperatures.length
    ? Math.max(...forecastTemperatures)
    : NaN;

  const minimumForecast = forecastTemperatures.length
    ? Math.min(...forecastTemperatures)
    : NaN;

  const goTo = (page) => {
    setActivePage(page);
    setMobileNavOpen(false);
  };

  const exportForecast = () => {
    const rows = [
      ["Month", "Predicted temperature (°C)", "Lower confidence (°C)", "Upper confidence (°C)"],
      ...forecast.map(item => [
        item.month, item.predicted_temperature, item.lower_ci, item.upper_ci
      ])
    ];
    const csv = rows.map(row =>
      row.map(value => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")
    ).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "climateai-forecast.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  // Historical Data filtering, sorting and pagination
  const filteredHistory = useMemo(() => {
    const search = historySearch.trim().toLowerCase();

    const filtered = history.filter(item => {
      const month = item.month ?? item.date ?? "";
      const temperature = getTemperature(item);
      const matchesSearch =
        !search ||
        String(month).toLowerCase().includes(search) ||
        formatMonth(month).toLowerCase().includes(search);
      const matchesMin =
        minTemperature === "" || temperature >= Number(minTemperature);
      const matchesMax =
        maxTemperature === "" || temperature <= Number(maxTemperature);

      return matchesSearch && matchesMin && matchesMax;
    });

    return filtered.sort((a, b) => {
      const dateA = String(a.month ?? a.date ?? "");
      const dateB = String(b.month ?? b.date ?? "");
      if (historySort === "oldest") return dateA.localeCompare(dateB);
      if (historySort === "newest") return dateB.localeCompare(dateA);
      if (historySort === "temperature-high") return getTemperature(b) - getTemperature(a);
      if (historySort === "temperature-low") return getTemperature(a) - getTemperature(b);
      return 0;
    });
  }, [history, historySearch, minTemperature, maxTemperature, historySort]);

  const totalHistoryPages = Math.max(1, Math.ceil(filteredHistory.length / historyPageSize));
  const paginatedHistory = filteredHistory.slice(
    (historyPage - 1) * historyPageSize,
    historyPage * historyPageSize
  );

  const exportHistory = () => {
    const rows = [
      ["Month", "Mean temperature (°C)", "Record type"],
      ...filteredHistory.map(item => [
        item.month ?? item.date, getTemperature(item), "Observed"
      ])
    ];
    const csv = rows.map(row =>
      row.map(value => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")
    ).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "climateai-historical-data.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const dashboard = (
    <>
      <section className="welcome-panel">
        <div className="welcome-copy">
          <span className="section-kicker">CLIMATE INTELLIGENCE OVERVIEW</span>
          <h2>Understand the climate.<br /><em>Anticipate what comes next.</em></h2>
          <p>Monthly mean air-temperature insights for Singapore – Changi Climate Station.</p>
          <div className="welcome-meta">
            <span><CheckCircle2 size={15} /> Historical dataset loaded</span>
            <span><CloudSun size={15} /> Monthly temperature monitoring</span>
          </div>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="sun-core"><CloudSun size={54} strokeWidth={1.25} /></div>
          <span className="art-chip chip-one">Climate data</span>
          <span className="art-chip chip-two">AI forecast</span>
        </div>
      </section>

      <section className="stats-grid">
        <Stat icon={Thermometer} label="Latest recorded temperature"
          value={`${fmt(latestTemp)}°C`} note="Last available observation" />
        <Stat icon={Database} label="Historical records"
          value={history.length.toLocaleString()} note="Monthly observations" tone="cyan" />
        <Stat icon={CalendarDays} label="Forecast horizon"
          value={`${forecast.length} months`} note="Model prediction window" tone="violet" />
        <Stat icon={TrendingUp} label="Forecast model"
          value="SARIMA" note="Seasonal time-series model" tone="green" />
      </section>

      <section className="content-grid">
        <article className="surface-card chart-card span-two">
          <div className="card-heading">
            <div>
              <span className="section-kicker">OBSERVATIONS</span>
              <h3>Temperature trend</h3>
              <p>Last 60 monthly recorded observations</p>
            </div>
            <span className="chart-legend"><i className="legend-dot teal" /> Actual temperature</span>
          </div>
          <TrendChart data={chartHistory} />
        </article>

        <article className="surface-card insight-card">
          <div className="card-heading">
            <div>
              <span className="section-kicker">FORECAST SNAPSHOT</span>
              <h3>Next 12 months</h3>
              <p>Model-generated temperature outlook</p>
            </div>
            <span className="mini-icon violet"><TrendingUp size={18} /></span>
          </div>
          <div className="snapshot-value">{fmt(averageForecast)}<small>°C</small></div>
          <p className="snapshot-caption">Average predicted temperature across the forecast period.</p>
          <div className="snapshot-list">
            {chartForecast.slice(0, 4).map(item => (
              <div key={item.month}>
                <span>{formatMonth(item.month)}</span>
                <strong>{fmt(item.temperature)}°C</strong>
              </div>
            ))}
          </div>
          <button className="text-action" onClick={() => goTo("Forecasting")}>
            Explore forecast <TrendingUp size={15} />
          </button>
        </article>

        <article className="surface-card metric-card span-two">
          <div className="card-heading">
            <div>
              <span className="section-kicker">MODEL DIAGNOSTICS</span>
              <h3>Model performance</h3>
              <p>Validation metrics returned by the backend</p>
            </div>
            <span className="mini-icon"><Gauge size={18} /></span>
          </div>
          <div className="metrics-grid">
            {metrics && Object.entries(metrics).map(([key, value]) => (
              <div className="metric-tile" key={key}>
                <span>{key.replaceAll("_", " ")}</span>
                <strong>{typeof value === "object" ? JSON.stringify(value) : String(value)}</strong>
              </div>
            ))}
            {!metrics && <p className="muted">No model metrics are available.</p>}
          </div>
        </article>
      </section>
    </>
  );

  const forecasting = (
    <>
      <div className="page-intro">
        <div>
          <span className="section-kicker">PREDICTIVE ANALYTICS</span>
          <h2>Temperature forecasting</h2>
          <p>Explore the SARIMA model&apos;s monthly predictions and uncertainty range.</p>
        </div>
        <button className="button-secondary" onClick={exportForecast} disabled={!forecast.length}>
          <Download size={16} /> Export CSV
        </button>
      </div>

      <section className="stats-grid">
        <Stat icon={TrendingUp} label="Average forecast"
          value={`${fmt(averageForecast)}°C`} note="Average predicted temperature" tone="violet" />
        <Stat icon={Thermometer} label="Maximum temperature"
          value={`${fmt(maximumForecast)}°C`} note="Highest predicted temperature" tone="green" />
        <Stat icon={Wind} label="Minimum temperature"
          value={`${fmt(minimumForecast)}°C`} note="Lowest predicted temperature" tone="cyan" />
        <Stat icon={CalendarDays} label="Forecast horizon"
          value={`${forecast.length} months`} note="Monthly SARIMA predictions" />
      </section>

      <article className="surface-card">
        <div className="card-heading">
          <div>
            <span className="section-kicker">TIME SERIES MODEL</span>
            <h3>Observed vs predicted temperature</h3>
            <p>Historical observations followed by the model forecast</p>
          </div>
          <div className="chart-legend forecast-legend">
            <span><i className="legend-dot teal" /> Historical</span>
            <span><i className="legend-dot purple" /> Predicted</span>
          </div>
        </div>
        <TrendChart data={combinedChart} showBand height={360} color="#7969e8" />
        <div className="chart-footnote">
          <i className="legend-dot purple" />
          Shaded area represents the lower and upper confidence bounds.
        </div>
      </article>

      <article className="surface-card table-card">
        <div className="card-heading">
          <div>
            <span className="section-kicker">MONTHLY BREAKDOWN</span>
            <h3>Forecast details</h3>
            <p>Predicted mean temperature and confidence interval (°C)</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Forecast month</th>
                <th>Predicted temperature</th>
                <th>Lower bound</th>
                <th>Upper bound</th>
              </tr>
            </thead>
            <tbody>
              {forecast.map(item => (
                <tr key={item.month}>
                  <td>{formatMonth(item.month)}</td>
                  <td><strong>{fmt(item.predicted_temperature)}°C</strong></td>
                  <td>{fmt(item.lower_ci)}°C</td>
                  <td>{fmt(item.upper_ci)}°C</td>
                </tr>
              ))}
              {!forecast.length && (
                <tr><td colSpan="4" className="history-empty">No forecast records available.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </article>

      <div className="notice">
        <Activity size={17} />
        <p>
          <strong>Dataset limitation:</strong> The available training data ends in June 2020.
          These model outputs cover July 2020–June 2021 and are not live December 2026 forecasts.
        </p>
      </div>
    </>
  );

  const historicalAverage = history.length
    ? history.reduce((sum, item) => sum + getTemperature(item), 0) / history.length
    : NaN;

  const historical = (
    <>
      <div className="page-intro">
        <div>
          <span className="section-kicker">CLIMATE RECORDS</span>
          <h2>Historical observations</h2>
          <p>Explore and analyze monthly mean air-temperature records.</p>
        </div>
        <button className="button-secondary" onClick={exportHistory} disabled={!filteredHistory.length}>
          <Download size={16} /> Export CSV
        </button>
      </div>

      <section className="stats-grid">
        <Stat icon={Database} label="Total records"
          value={history.length.toLocaleString()} note="Monthly observations" />
        <Stat icon={CalendarDays} label="First observation"
          value={formatMonth(history[0]?.month ?? history[0]?.date)}
          note="Dataset start" tone="cyan" />
        <Stat icon={CalendarDays} label="Last observation"
          value={formatMonth(latest?.month ?? latest?.date)}
          note="Dataset end" tone="violet" />
        <Stat icon={Thermometer} label="Average temperature"
          value={`${fmt(historicalAverage)}°C`} note="Historical average" tone="green" />
      </section>

      <article className="surface-card">
        <div className="card-heading">
          <div>
            <span className="section-kicker">HISTORICAL SERIES</span>
            <h3>Monthly temperature trend</h3>
            <p>Complete historical observations</p>
          </div>
          <span className="chart-legend"><i className="legend-dot teal" /> Actual temperature</span>
        </div>
        <TrendChart
          data={history.map(item => ({
            month: item.month ?? item.date,
            temperature: getTemperature(item)
          }))}
          height={350}
        />
      </article>

      <article className="surface-card table-card">
        <div className="card-heading">
          <div>
            <span className="section-kicker">DATA EXPLORER</span>
            <h3>Historical data records</h3>
            <p>Showing {filteredHistory.length} of {history.length} monthly observations</p>
          </div>
        </div>

        <div className="history-filters">
          <div className="history-search">
            <label htmlFor="history-search">Search month / year</label>
            <input
              id="history-search"
              type="text"
              placeholder="e.g. 2019 or Jan 2020"
              value={historySearch}
              onChange={event => {
                setHistorySearch(event.target.value);
                setHistoryPage(1);
              }}
            />
          </div>

          <div className="history-filter-field">
            <label htmlFor="min-temperature">Minimum °C</label>
            <input
              id="min-temperature"
              type="number"
              step="0.1"
              placeholder="Min temp"
              value={minTemperature}
              onChange={event => {
                setMinTemperature(event.target.value);
                setHistoryPage(1);
              }}
            />
          </div>

          <div className="history-filter-field">
            <label htmlFor="max-temperature">Maximum °C</label>
            <input
              id="max-temperature"
              type="number"
              step="0.1"
              placeholder="Max temp"
              value={maxTemperature}
              onChange={event => {
                setMaxTemperature(event.target.value);
                setHistoryPage(1);
              }}
            />
          </div>

          <div className="history-filter-field">
            <label htmlFor="history-sort">Sort records</label>
            <select
              id="history-sort"
              value={historySort}
              onChange={event => {
                setHistorySort(event.target.value);
                setHistoryPage(1);
              }}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="temperature-high">Highest temperature</option>
              <option value="temperature-low">Lowest temperature</option>
            </select>
          </div>

          <button
            className="button-secondary history-reset"
            onClick={() => {
              setHistorySearch("");
              setMinTemperature("");
              setMaxTemperature("");
              setHistorySort("newest");
              setHistoryPage(1);
            }}
          >
            Reset filters
          </button>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Sr. No.</th>
                <th>Month</th>
                <th>Mean temperature</th>
                <th>Record type</th>
              </tr>
            </thead>
            <tbody>
              {paginatedHistory.length > 0 ? (
                paginatedHistory.map((item, index) => (
                  <tr key={`${item.month ?? item.date}-${index}`}>
                    <td>{(historyPage - 1) * historyPageSize + index + 1}</td>
                    <td>{formatMonth(item.month ?? item.date)}</td>
                    <td><strong>{fmt(getTemperature(item))}°C</strong></td>
                    <td><span className="status-pill">Observed</span></td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" className="history-empty">
                    No historical records found. Try changing your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="history-pagination">
          <div className="page-size-control">
            <label htmlFor="history-page-size">Rows per page</label>
            <select
              id="history-page-size"
              value={historyPageSize}
              onChange={event => {
                setHistoryPageSize(Number(event.target.value));
                setHistoryPage(1);
              }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>

          <span className="history-page-info">
            Page {historyPage} of {totalHistoryPages}
          </span>

          <div className="history-page-buttons">
            <button
              className="button-secondary"
              disabled={historyPage <= 1}
              onClick={() => setHistoryPage(page => Math.max(1, page - 1))}
            >
              Previous
            </button>
            <button
              className="button-secondary"
              disabled={historyPage >= totalHistoryPages}
              onClick={() => setHistoryPage(page => Math.min(totalHistoryPages, page + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </article>
    </>
  );

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><CloudSun size={23} /></div>
          <div>
            <strong>ClimateAI</strong>
            <span>CLIMATE INTELLIGENCE</span>
          </div>
          <button className="mobile-close" onClick={() => setMobileNavOpen(false)}
            aria-label="Close menu"><X size={19} /></button>
        </div>

        <div className="nav-caption">WORKSPACE</div>
        <nav className="side-nav">
          {navigation.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={`nav-item ${activePage === name ? "active" : ""}`}
              onClick={() => goTo(name)}
            >
              <Icon size={18} />
              <span>{name}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-status"><span /> API service</div>
          <p>AI-powered climate insights</p>
          <small>CLIMATEAI · VERSION 1.0</small>
        </div>
      </aside>

      {mobileNavOpen && (
        <button className="mobile-backdrop" onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation" />
      )}

      <main className="main-content">
        <header className="top-header">
          <div className="header-left">
            <button className="mobile-menu" onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"><Menu size={20} /></button>
            <div className="breadcrumb">
              CLIMATEAI <span>/</span> {activePage.toUpperCase()}
            </div>
          </div>

          <div className="header-actions">
            <span className="connection"><i /> API CONNECTED</span>
            <button className="refresh-button" onClick={loadDashboard} disabled={refreshing}>
              <RefreshCw size={15} className={refreshing ? "spin" : ""} />
              {refreshing ? "Refreshing" : "Refresh data"}
            </button>
          </div>
        </header>

        <div className="page-content">
          {error && <div className="error-banner">{error}</div>}
          {loading ? (
            <div className="loading-state">
              <span className="loader" />Loading ClimateAI data...
            </div>
          ) : (
            <>
              {activePage === "Dashboard" && dashboard}
              {activePage === "Forecasting" && forecasting}
              {activePage === "Historical Data" && historical}
            </>
          )}
          <footer className="app-footer">
            <span>ClimateAI</span> · Monthly Mean Air Temperature Intelligence
            <span>Data source: Singapore Changi Climate Station</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

export default App;