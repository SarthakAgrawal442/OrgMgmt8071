import React, { useState, useEffect } from "react";
import axios from "axios";
import {
  Chart as ChartJS,
  CategoryScale, LinearScale, BarElement, LineElement,
  PointElement, ArcElement, Title, Tooltip, Legend
} from "chart.js";
import { Bar, Line } from "react-chartjs-2";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import "./App.css";

ChartJS.register(
  CategoryScale, LinearScale, BarElement, LineElement,
  PointElement, ArcElement, Title, Tooltip, Legend
);

const API = "/api/Reports";

const QUERIES = [
  { key: "monthly-time-by-city", label: "Monthly Time by City",  description: "Monthly time spent per city (last 6 months)" },
  { key: "staff-performance",    label: "Staff Performance",      description: "Completions, hours, variance and revenue per staff" },
  { key: "service-demand",       label: "Service Demand",         description: "Bookings and revenue by service type per month" },
  { key: "cancellation-trend",   label: "Cancellation Trend",     description: "Monthly cancellation rate trend over time" },
];

const COLORS = ["#4f98a3","#6daa45","#da7101","#a12c7b","#006494","#d19900","#a13544","#7a39bb"];

function buildMonthlyByCity(data) {
  const cities = [...new Set(data.map((r) => r.city))];
  const labels  = [...new Set(data.map((r) => `${r.month} ${r.year}`))];
  return {
    labels,
    datasets: cities.map((city, i) => ({
      label: city,
      data: labels.map((lbl) => {
        const [mon, yr] = lbl.split(" ");
        const row = data.find((r) => r.city === city && r.month === mon && String(r.year) === yr);
        return row?.totalTimeUnits ?? 0;
      }),
      backgroundColor: COLORS[i % COLORS.length],
    })),
  };
}

function buildStaffPerformance(data) {
  return {
    labels: data.map((r) => r.staffName),
    datasets: [
      { label: "Completed", data: data.map((r) => r.completed), backgroundColor: COLORS[0] },
      { label: "Cancelled", data: data.map((r) => r.cancelled), backgroundColor: COLORS[2] },
    ],
  };
}

function buildServiceDemand(data) {
  const services = [...new Set(data.map((r) => r.serviceName))];
  const labels    = [...new Set(data.map((r) => `${r.month} ${r.year}`))];
  return {
    labels,
    datasets: services.map((svc, i) => ({
      label: svc,
      data: labels.map((lbl) => {
        const [mon, yr] = lbl.split(" ");
        const row = data.find((r) => r.serviceName === svc && r.month === mon && String(r.year) === yr);
        return row?.totalBookings ?? 0;
      }),
      backgroundColor: COLORS[i % COLORS.length],
    })),
  };
}

function buildCancellationTrend(data) {
  return {
    labels: data.map((r) => `${r.month} ${r.year}`),
    datasets: [{
      label: "Cancellation Rate (%)",
      data: data.map((r) => Number(r.cancellationRate)),
      borderColor: COLORS[3],
      backgroundColor: COLORS[3] + "33",
      fill: true,
      tension: 0.3,
    }],
  };
}

const COLUMNS = {
  "monthly-time-by-city": ["Year","Month","City","TotalTimeUnits","ServiceCount","TotalCost"],
  "staff-performance":    ["StaffName","JobTitle","TotalScheduled","Completed","Cancelled","TotalHours","AvgVariance","TotalRevenue"],
  "service-demand":       ["ServiceName","Year","Month","TotalBookings","TotalHours","TotalRevenue"],
  "cancellation-trend":   ["Year","Month","Total","Cancelled","CancellationRate"],
};

function getVal(row, col) {
  return row[col[0].toLowerCase() + col.slice(1)] ?? row[col] ?? "";
}

function exportExcel(key, data) {
  const cols = COLUMNS[key];
  const rows = data.map((r) => {
    const obj = {};
    cols.forEach((c) => { obj[c] = getVal(r, c); });
    return obj;
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Report");
  const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  saveAs(new Blob([buf], { type: "application/octet-stream" }), `${key}-report.xlsx`);
}

export default function App() {
  const [activeQuery, setActiveQuery] = useState("monthly-time-by-city");
  const [data, setData]               = useState([]);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState(null);

  useEffect(() => {
    setLoading(true); setError(null); setData([]);
    axios.get(`${API}/${activeQuery}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [activeQuery]);

  const chartData =
    activeQuery === "monthly-time-by-city" ? buildMonthlyByCity(data)   :
    activeQuery === "staff-performance"    ? buildStaffPerformance(data) :
    activeQuery === "service-demand"       ? buildServiceDemand(data)    :
                                             buildCancellationTrend(data);

  const chartOptions = { responsive: true, plugins: { legend: { position: "top" } } };
  const activeInfo = QUERIES.find((q) => q.key === activeQuery);

  return (
    <div style={s.page}>
      <div style={s.header}>
        <h1 style={s.title}>OLAP Analytics Dashboard</h1>
        <p style={s.subtitle}>OrgMgmt Data Warehouse Reports</p>
      </div>

      <div style={s.controls} className="no-print">
        {QUERIES.map((q) => (
          <button key={q.key} onClick={() => setActiveQuery(q.key)}
            style={{ ...s.tab, ...(activeQuery === q.key ? s.tabActive : {}) }}>
            {q.label}
          </button>
        ))}
      </div>

      <div style={s.descBox}>
        <strong>{activeInfo.label}:</strong> {activeInfo.description}
      </div>

      <div style={s.actions} className="no-print">
        <button style={s.btn} onClick={() => window.print()}>🖨 Print Report</button>
        <button style={s.btn} onClick={() => exportExcel(activeQuery, data)}>📥 Export to Excel</button>
      </div>

      {loading && <p style={s.status}>Loading...</p>}
      {error   && <p style={{ ...s.status, color: "red" }}>Error: {error}</p>}

      {!loading && !error && data.length > 0 && (
        <>
          <div style={s.chartBox}>
            {activeQuery === "cancellation-trend" ? (
              <Line data={chartData} options={chartOptions} />
            ) : activeQuery === "staff-performance" ? (
              <Bar data={chartData} options={{ ...chartOptions, indexAxis: "y" }} />
            ) : (
              <Bar data={chartData} options={chartOptions} />
            )}
          </div>
          <div style={s.tableWrap}>
            <table style={s.table}>
              <thead>
                <tr>{COLUMNS[activeQuery].map((col) => <th key={col} style={s.th}>{col}</th>)}</tr>
              </thead>
              <tbody>
                {data.map((row, i) => (
                  <tr key={i} style={i % 2 === 0 ? s.trEven : s.trOdd}>
                    {COLUMNS[activeQuery].map((col, j) => (
                      <td key={j} style={s.td}>{String(getVal(row, col))}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {!loading && !error && data.length === 0 && (
        <p style={s.status}>No data found. Run ETL first via POST /api/Etl/run</p>
      )}
    </div>
  );
}

const s = {
  page:      { fontFamily: "system-ui, sans-serif", maxWidth: 1100, margin: "0 auto", padding: 24 },
  header:    { borderBottom: "2px solid #4f98a3", paddingBottom: 12, marginBottom: 20 },
  title:     { margin: 0, fontSize: 28, color: "#0c4e54" },
  subtitle:  { margin: "4px 0 0", color: "#7a7974", fontSize: 14 },
  controls:  { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 },
  tab:       { padding: "8px 16px", border: "1px solid #d4d1ca", borderRadius: 6, background: "#f7f6f2", cursor: "pointer", fontSize: 14 },
  tabActive: { background: "#4f98a3", color: "#fff", borderColor: "#4f98a3" },
  descBox:   { background: "#f3f0ec", borderLeft: "4px solid #4f98a3", padding: "10px 14px", borderRadius: 4, marginBottom: 16, fontSize: 14 },
  actions:   { display: "flex", gap: 10, marginBottom: 20 },
  btn:       { padding: "8px 18px", background: "#01696f", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 14 },
  chartBox:  { background: "#fff", border: "1px solid #dcd9d5", borderRadius: 8, padding: 20, marginBottom: 24 },
  tableWrap: { overflowX: "auto" },
  table:     { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th:        { background: "#0c4e54", color: "#fff", padding: "8px 12px", textAlign: "left" },
  td:        { padding: "7px 12px", borderBottom: "1px solid #e0deda" },
  trEven:    { background: "#fff" },
  trOdd:     { background: "#f9f8f5" },
  status:    { textAlign: "center", padding: 40, color: "#7a7974", fontSize: 16 },
};