import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  fetchAdminDashboard,
  fetchAdminEmailEvents,
  fetchAdminRevenue,
} from "../../../services/api";

import AdminNavigation from "./AdminNavigation";

// --------------------------------------------------
// EMAIL BAR CHART
// --------------------------------------------------

function EmailBarChart({ title, data }) {
  const maxValue = Math.max(...data.map((item) => item.value), 1);

  return (
    <div className="card-panel">
      <h3>{title}</h3>

      {data.length === 0 ? (
        <p>No data available yet.</p>
      ) : (
        data.map((item) => (
          <div key={item.name} style={{ marginBottom: "14px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>{item.name}</span>
              <strong>{item.value}</strong>
            </div>

            <div
              style={{
                height: "12px",
                background: "#ddd",
                borderRadius: "6px",
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: `${(item.value / maxValue) * 100}%`,
                  background: "#2878c8",
                  borderRadius: "6px",
                }}
              />
            </div>
          </div>
        ))
      )}
    </div>
  );
}

// --------------------------------------------------
// REVENUE SUMMARY CARD
// --------------------------------------------------

function RevenueCard({ title, amount, currency }) {
  const formattedAmount = new Intl.NumberFormat("en-FI", {
    style: "currency",
    currency: currency || "EUR",
  }).format(Number(amount) || 0);

  return (
    <div className="card-panel">
      <p style={{ marginBottom: "8px" }}>{title}</p>

      <h2 style={{ margin: 0, fontSize: "clamp(20px, 3vw, 28px)" }}>
        {formattedAmount}
      </h2>
    </div>
  );
}

// --------------------------------------------------
// REVENUE LINE CHART
// --------------------------------------------------

function RevenueLineChart({ data, currency }) {
  const chartWidth = 900;
  const chartHeight = 340;

  const leftPadding = 75;
  const rightPadding = 25;
  const topPadding = 25;
  const bottomPadding = 65;

  const graphWidth = chartWidth - leftPadding - rightPadding;
  const graphHeight = chartHeight - topPadding - bottomPadding;

  const values = data.map((item) => Number(item.revenue) || 0);

  const maxValue = Math.max(...values, 1);
  const yMax = Math.ceil(maxValue / 10) * 10 || 10;

  const points = data.map((item, index) => {
    const x =
      leftPadding +
      (data.length <= 1
        ? graphWidth / 2
        : (index / (data.length - 1)) * graphWidth);

    const revenue = Number(item.revenue) || 0;

    const y = topPadding + graphHeight - (revenue / yMax) * graphHeight;

    return {
      x,
      y,
      revenue,
      label: item.label,
    };
  });

  const linePoints = points.map((point) => `${point.x},${point.y}`).join(" ");

  const formatMoney = (value) =>
    new Intl.NumberFormat("en-FI", {
      style: "currency",
      currency: currency || "EUR",
      maximumFractionDigits: 0,
    }).format(value);

  const labelIndexes = new Set();

  if (data.length > 0) {
    labelIndexes.add(0);
    labelIndexes.add(data.length - 1);

    const interval = Math.ceil(data.length / 6);

    for (let i = 0; i < data.length; i += interval) {
      labelIndexes.add(i);
    }
  }

  if (data.length === 0) {
    return <p>No revenue trend data available.</p>;
  }

  return (
    <div style={{ width: "100%", overflowX: "auto" }}>
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        role="img"
        aria-label="Revenue line chart"
        style={{
          width: "100%",
          minWidth: "550px",
          display: "block",
        }}
      >
        {/* Y AXIS GRID AND LABELS */}
        {[0, 1, 2, 3, 4].map((step) => {
          const value = (yMax / 4) * step;
          const y = topPadding + graphHeight - (step / 4) * graphHeight;

          return (
            <g key={step}>
              <line
                x1={leftPadding}
                y1={y}
                x2={chartWidth - rightPadding}
                y2={y}
                stroke="#ddd"
                strokeDasharray="4 4"
              />

              <text
                x={leftPadding - 12}
                y={y + 4}
                textAnchor="end"
                fontSize="12"
                fill="currentColor"
              >
                {formatMoney(value)}
              </text>
            </g>
          );
        })}

        {/* X AXIS */}
        <line
          x1={leftPadding}
          y1={topPadding + graphHeight}
          x2={chartWidth - rightPadding}
          y2={topPadding + graphHeight}
          stroke="currentColor"
          opacity="0.5"
        />

        {/* REVENUE LINE */}
        {points.length > 1 && (
          <polyline
            points={linePoints}
            fill="none"
            stroke="#2878c8"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* DATA POINTS AND TOOLTIP-LIKE LABELS */}
        {points.map((point, index) => (
          <g key={point.label}>
            <circle
              cx={point.x}
              cy={point.y}
              r={data.length > 35 ? 2.5 : 4}
              fill="#2878c8"
            >
              <title>
                {point.label}: {formatMoney(point.revenue)}
              </title>
            </circle>

            {labelIndexes.has(index) && (
              <text
                x={point.x}
                y={topPadding + graphHeight + 24}
                textAnchor="middle"
                fontSize="11"
                fill="currentColor"
              >
                {point.label}
              </text>
            )}
          </g>
        ))}

        {/* AXIS TITLES */}
        <text
          x="16"
          y={chartHeight / 2}
          textAnchor="middle"
          fontSize="12"
          fill="currentColor"
          transform={`rotate(-90 16 ${chartHeight / 2})`}
        >
          Revenue ({currency || "EUR"})
        </text>

        <text
          x={leftPadding + graphWidth / 2}
          y={chartHeight - 8}
          textAnchor="middle"
          fontSize="12"
          fill="currentColor"
        >
          Date
        </text>
      </svg>
    </div>
  );
}

// --------------------------------------------------
// REVENUE DASHBOARD
// --------------------------------------------------

function RevenueDashboard() {
  const [revenueData, setRevenueData] = useState(null);
  const [revenueLoading, setRevenueLoading] = useState(true);
  const [revenueError, setRevenueError] = useState("");
  const [chartPeriod, setChartPeriod] = useState("monthly");

  useEffect(() => {
    let cancelled = false;

    async function loadRevenue() {
      try {
        setRevenueLoading(true);
        setRevenueError("");

        const data = await fetchAdminRevenue();

        if (!cancelled) {
          setRevenueData(data);
        }
      } catch (error) {
        if (!cancelled) {
          setRevenueError(
            error.message || "Failed to load revenue information.",
          );
        }
      } finally {
        if (!cancelled) {
          setRevenueLoading(false);
        }
      }
    }

    loadRevenue();

    return () => {
      cancelled = true;
    };
  }, []);

  const currency = revenueData?.currency || "EUR";
  const summary = revenueData?.summary || {};

  const chartData =
    chartPeriod === "monthly"
      ? revenueData?.monthlyTrend || []
      : revenueData?.dailyTrend || [];

  return (
    <section className="card-panel" style={{ marginTop: "24px" }}>
      <h2>Revenue Dashboard</h2>

      {revenueLoading && <p>Loading revenue data...</p>}

      {revenueError && (
        <p className="state-message error" role="alert">
          {revenueError}
        </p>
      )}

      {!revenueLoading && revenueData && (
        <>
          {/* REVENUE SUMMARY CARDS */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
              gap: "14px",
              marginTop: "20px",
              marginBottom: "28px",
            }}
          >
            <RevenueCard
              title="Today's Revenue"
              amount={summary.today}
              currency={currency}
            />

            <RevenueCard
              title="This Week"
              amount={summary.thisWeek}
              currency={currency}
            />

            <RevenueCard
              title="This Month"
              amount={summary.thisMonth}
              currency={currency}
            />

            <RevenueCard
              title="This Year"
              amount={summary.thisYear}
              currency={currency}
            />
          </div>

          {/* REVENUE GRAPH */}
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
                marginBottom: "16px",
              }}
            >
              <div>
                <h3 style={{ margin: 0 }}>Revenue Trend</h3>

                <p style={{ margin: "6px 0 0", opacity: 0.7 }}>
                  Revenue over time in {currency}
                </p>
              </div>

              <select
                value={chartPeriod}
                onChange={(event) => setChartPeriod(event.target.value)}
                aria-label="Select revenue chart period"
                style={{
                  padding: "10px 12px",
                  borderRadius: "6px",
                  border: "1px solid #ccc",
                  cursor: "pointer",
                }}
              >
                <option value="monthly">Last 12 Months</option>
                <option value="daily">This Month (Daily)</option>
              </select>
            </div>

            <RevenueLineChart data={chartData} currency={currency} />
          </div>
        </>
      )}

      {!revenueLoading && !revenueData && !revenueError && (
        <p>No revenue data available.</p>
      )}
    </section>
  );
}

// --------------------------------------------------
// MAIN ADMIN DASHBOARD
// --------------------------------------------------

export default function AdminDashboard() {
  const [adminData, setAdminData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [emailData, setEmailData] = useState(null);
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [emailPage, setEmailPage] = useState(1);

  const [emailExpanded, setEmailExpanded] = useState(false);
  const [mailingListExpanded, setMailingListExpanded] = useState(false);

  const navigate = useNavigate();

  // Load general admin dashboard data
  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      try {
        const data = await fetchAdminDashboard();

        if (!cancelled) {
          setAdminData(data);
        }
      } catch (err) {
        if (cancelled) return;

        if (err.status === 401) {
          navigate("/login");
        } else if (err.status === 403) {
          setError("Access denied. Administrator access is required.");
        } else {
          setError(err.message || "Failed to load admin data.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  // Load email monitoring data when the section is expanded
  useEffect(() => {
    if (!emailExpanded) return;

    let cancelled = false;

    async function loadEmailData() {
      setEmailLoading(true);
      setEmailError("");

      try {
        const data = await fetchAdminEmailEvents(emailPage, 10);

        if (!cancelled) {
          setEmailData(data);
        }
      } catch (err) {
        if (cancelled) return;

        if (err.status === 401) {
          navigate("/login");
        } else if (err.status === 403) {
          setEmailError("Administrator access is required.");
        } else {
          setEmailError(err.message || "Failed to load email monitoring data.");
        }
      } finally {
        if (!cancelled) {
          setEmailLoading(false);
        }
      }
    }

    loadEmailData();

    return () => {
      cancelled = true;
    };
  }, [emailExpanded, emailPage, navigate]);

  if (loading) {
    return (
      <div className="admin-page">
        <AdminNavigation />

        <main className="admin-page-content">
          <div className="state-message">Loading admin portal...</div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className="admin-page">
        <AdminNavigation />

        <main className="admin-page-content">
          <div className="state-message error" role="alert">
            {error}
          </div>
        </main>
      </div>
    );
  }

  const stats = emailData?.stats;
  const pagination = emailData?.pagination;
  const events = emailData?.events || [];
  const mailingList = emailData?.mailingList || [];

  return (
    <div className="admin-page">
      <AdminNavigation />

      <main className="admin-page-content">
        <h1 className="page-title admin-title">Admin Management Dashboard</h1>

        <p className="page-subtitle">
          {adminData?.message || "Manage your cinema."}
        </p>

        {/* SYSTEM STATISTICS */}
        <div className="card-panel">
          <h2>System Statistics</h2>

          <p>
            <strong>Total Registered Users:</strong>{" "}
            {adminData?.stats?.totalUsers ?? 0}
          </p>

          <p>
            <strong>Active Administrator:</strong>{" "}
            {adminData?.stats?.activeAdmin ?? "Not available"}
          </p>
        </div>

        {/* REVENUE DASHBOARD - ALWAYS VISIBLE */}
        <RevenueDashboard />

        {/* EMAIL MONITORING - COLLAPSIBLE */}
        <section className="card-panel" style={{ marginTop: "24px" }}>
          <button
            type="button"
            onClick={() => setEmailExpanded((current) => !current)}
            aria-expanded={emailExpanded}
            style={{
              width: "100%",
              display: "flex",
              justifyContent: "space-between",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              fontSize: "18px",
              fontWeight: "bold",
              padding: "8px 0",
              color: "inherit",
            }}
          >
            <span>Email Monitoring</span>
            <span>{emailExpanded ? "−" : "+"}</span>
          </button>

          {emailExpanded && (
            <div style={{ marginTop: "20px" }}>
              {emailLoading && <p>Loading email records...</p>}

              {emailError && (
                <p className="state-message error" role="alert">
                  {emailError}
                </p>
              )}

              {!emailLoading && !emailError && emailData && (
                <>
                  {/* EMAIL SUMMARY */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(140px, 1fr))",
                      gap: "12px",
                      marginBottom: "24px",
                    }}
                  >
                    {[
                      ["Total Emails", stats?.total ?? 0],
                      ["Accepted", stats?.accepted ?? 0],
                      ["Failed", stats?.failed ?? 0],
                      ["Success Rate", `${stats?.successRate ?? 0}%`],
                    ].map(([label, value]) => (
                      <div className="card-panel" key={label}>
                        <p>{label}</p>
                        <h2>{value}</h2>
                      </div>
                    ))}
                  </div>

                  {/* EMAILS BY EVENT TYPE */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(240px, 1fr))",
                      gap: "16px",
                      marginBottom: "24px",
                    }}
                  >
                    <EmailBarChart
                      title="Emails by Event Type"
                      data={stats?.byEvent || []}
                    />
                  </div>

                  {/* EMAIL HISTORY */}
                  <h3>Email History</h3>

                  <div style={{ overflowX: "auto" }}>
                    <table
                      style={{
                        width: "100%",
                        borderCollapse: "collapse",
                      }}
                    >
                      <thead>
                        <tr>
                          {[
                            "Date",
                            "Event",
                            "Recipient",
                            "Subject",
                            "Provider",
                            "Status",
                          ].map((heading) => (
                            <th
                              key={heading}
                              style={{
                                textAlign: "left",
                                padding: "10px",
                              }}
                            >
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody>
                        {events.map((event) => (
                          <tr key={event.eventId}>
                            <td style={{ padding: "10px" }}>
                              {event.timestamp
                                ? new Date(event.timestamp).toLocaleString()
                                : "—"}
                            </td>

                            <td style={{ padding: "10px" }}>
                              {event.event || "—"}
                            </td>

                            <td style={{ padding: "10px" }}>
                              {event.recipient || "—"}
                            </td>

                            <td style={{ padding: "10px" }}>
                              {event.subject || "—"}
                            </td>

                            <td style={{ padding: "10px" }}>
                              {event.provider || "—"}
                            </td>

                            <td style={{ padding: "10px" }}>
                              {event.status || "—"}
                            </td>
                          </tr>
                        ))}

                        {events.length === 0 && (
                          <tr>
                            <td colSpan="6" style={{ padding: "16px" }}>
                              No email records found.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* CUSTOMER MAILING LIST */}
                  <section
                    style={{
                      marginTop: "24px",
                      border: "1px solid #ddd",
                      borderRadius: "8px",
                      padding: "16px",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setMailingListExpanded((current) => !current)
                      }
                      aria-expanded={mailingListExpanded}
                      style={{
                        width: "100%",
                        display: "flex",
                        justifyContent: "space-between",
                        background: "transparent",
                        border: "none",
                        cursor: "pointer",
                        fontSize: "17px",
                        fontWeight: "bold",
                        padding: "8px 0",
                        color: "inherit",
                      }}
                    >
                      <span>Customer Mailing List</span>

                      <span>{mailingListExpanded ? "−" : "+"}</span>
                    </button>

                    {mailingListExpanded && (
                      <div style={{ marginTop: "16px" }}>
                        <p>
                          Total unique email contacts:{" "}
                          <strong>{mailingList.length}</strong>
                        </p>

                        <p>
                          Addresses are collected from email event records in
                          Google Sheets. This list does not establish marketing
                          consent.
                        </p>

                        <div style={{ overflowX: "auto" }}>
                          <table
                            style={{
                              width: "100%",
                              borderCollapse: "collapse",
                            }}
                          >
                            <thead>
                              <tr>
                                {[
                                  "Email Address",
                                  "Last Email Date",
                                  "Email Events",
                                ].map((heading) => (
                                  <th
                                    key={heading}
                                    style={{
                                      textAlign: "left",
                                      padding: "10px",
                                    }}
                                  >
                                    {heading}
                                  </th>
                                ))}
                              </tr>
                            </thead>

                            <tbody>
                              {mailingList.map((contact) => (
                                <tr key={contact.email}>
                                  <td style={{ padding: "10px" }}>
                                    {contact.email || "—"}
                                  </td>

                                  <td style={{ padding: "10px" }}>
                                    {contact.lastEmailDate
                                      ? new Date(
                                          contact.lastEmailDate,
                                        ).toLocaleString()
                                      : "—"}
                                  </td>

                                  <td style={{ padding: "10px" }}>
                                    {contact.emailCount ?? 0}
                                  </td>
                                </tr>
                              ))}

                              {mailingList.length === 0 && (
                                <tr>
                                  <td colSpan="3" style={{ padding: "16px" }}>
                                    No email contacts found.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </section>

                  {/* EMAIL HISTORY PAGINATION */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginTop: "20px",
                    }}
                  >
                    <button
                      type="button"
                      disabled={emailPage <= 1 || emailLoading}
                      onClick={() => setEmailPage((page) => page - 1)}
                    >
                      Previous
                    </button>

                    <span>
                      Page {pagination?.page ?? 1} of{" "}
                      {pagination?.totalPages ?? 0}
                    </span>

                    <button
                      type="button"
                      disabled={
                        emailPage >= (pagination?.totalPages ?? 0) ||
                        emailLoading
                      }
                      onClick={() => setEmailPage((page) => page + 1)}
                    >
                      Next
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
