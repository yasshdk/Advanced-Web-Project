import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchAdminPrivateScreenings,
  fetchAdminImportedMovies,
  updatePrivateScreeningStatus,
} from "../../../services/api";
import AdminNavigation from "./AdminNavigation";

function formatDate(dateStr) {
  if (!dateStr) return "";
  const cleanStr = String(dateStr).split("T")[0];
  const parts = cleanStr.split("-");
  if (parts.length === 3) {
    const [year, month, day] = parts;
    const dateObj = new Date(year, month - 1, day);
    if (!Number.isNaN(dateObj.getTime())) {
      return dateObj.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
  }
  return cleanStr;
}

function formatTime(timeStr) {
  if (!timeStr) return "";
  const parts = String(timeStr).split(":");
  if (parts.length >= 2) {
    return `${parts[0]}:${parts[1]}`;
  }
  return timeStr;
}

export default function AdminPrivateScreenings() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [posterMap, setPosterMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      try {
        setError("");
        const [requestsData, moviesData] = await Promise.all([
          fetchAdminPrivateScreenings(),
          fetchAdminImportedMovies().catch(() => []),
        ]);

        if (cancelled) return;

        const movieList = Array.isArray(moviesData)
          ? moviesData
          : moviesData?.movies || [];
        const map = {};

        movieList.forEach((movie) => {
          if (movie.title && movie.poster_path) {
            map[movie.title.trim().toLowerCase()] = movie.poster_path;
          }
        });

        setPosterMap(map);
        setRequests(Array.isArray(requestsData) ? requestsData : []);
      } catch (err) {
        if (cancelled) return;

        if (err.status === 401) {
          navigate("/login");
          return;
        }

        if (err.status === 403) {
          setError("Access denied. Administrator access is required.");
          return;
        }

        setError(err.message || "Could not load private screening requests.");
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

  async function handleStatusChange(id, newStatus) {
    setError("");
    setNotice("");

    try {
      const response = await updatePrivateScreeningStatus(id, {
        status: newStatus,
      });

      setRequests((prev) =>
        prev.map((req) => (req.id === id ? response.request : req)),
      );

      setNotice(`Request #${id} has been marked as ${newStatus}.`);
    } catch (err) {
      if (err.status === 401) {
        navigate("/login");
        return;
      }

      if (err.status === 403) {
        setError("Access denied. Administrator access is required.");
      } else {
        setError(err.message || "Failed to update request status.");
      }
    }
  }

  return (
    <div className="admin-page">
      <AdminNavigation />

      <main className="admin-page-content">
        <h1 className="page-title admin-title">Private Screening Requests</h1>

        <p className="page-subtitle">
          Review and manage corporate and group booking requests for cinema
          auditoriums.
        </p>

        {error && (
          <div className="state-message error" role="alert">
            {error}
          </div>
        )}

        {notice && (
          <div className="state-message" role="status">
            {notice}
          </div>
        )}

        {loading ? (
          <div className="state-message">
            Loading private screening requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="state-message">
            No private screening requests found.
          </div>
        ) : (
          <div
            className="card-panel"
            style={{ overflowX: "auto", width: "100%" }}
          >
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                textAlign: "left",
              }}
            >
              <thead>
                <tr style={{ borderBottom: "2px solid #ddd" }}>
                  <th style={{ padding: "12px", width: "70px" }}>Movie</th>
                  <th style={{ padding: "12px" }}>Company / Contact</th>
                  <th style={{ padding: "12px" }}>Theater & Schedule</th>
                  <th style={{ padding: "12px" }}>Guests & Refreshments</th>
                  <th style={{ padding: "12px" }}>Additional Notes</th>
                  <th style={{ padding: "12px" }}>Status</th>
                  <th style={{ padding: "12px", textAlign: "right" }}>
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>
                {requests.map((req) => {
                  const titleKey = req.requested_movie_title
                    ? req.requested_movie_title.trim().toLowerCase()
                    : "";

                  const posterPath = posterMap[titleKey];

                  const posterUrl = posterPath
                    ? `https://image.tmdb.org/t/p/w92${posterPath}`
                    : null;

                  const formattedDate = formatDate(req.preferred_date);
                  const formattedTime = formatTime(req.preferred_start_time);

                  return (
                    <tr key={req.id} style={{ borderBottom: "1px solid #eee" }}>
                      <td style={{ padding: "12px" }}>
                        {posterUrl ? (
                          <img
                            src={posterUrl}
                            alt={req.requested_movie_title}
                            style={{
                              width: "45px",
                              height: "65px",
                              objectFit: "cover",
                              borderRadius: "4px",
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: "45px",
                              height: "65px",
                              background: "#eee",
                              borderRadius: "4px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: "10px",
                              color: "#666",
                              textAlign: "center",
                            }}
                          >
                            Film
                          </div>
                        )}
                      </td>

                      <td style={{ padding: "12px" }}>
                        <strong>
                          {req.company_name || "Independent Group"}
                        </strong>
                        <br />
                        <small style={{ color: "#444" }}>
                          {req.contact_person}
                        </small>
                        <br />
                        <small style={{ color: "#666" }}>{req.email}</small>
                        <br />
                        <small style={{ color: "#666" }}>{req.phone}</small>
                      </td>

                      <td style={{ padding: "12px" }}>
                        <strong>
                          {req.requested_movie_title || "Custom Request"}
                        </strong>
                        <br />
                        <small style={{ color: "#666" }}>
                          Theater: {req.auditorium_name || req.auditorium_id}
                        </small>
                        <br />
                        <small style={{ fontWeight: 600, color: "#222" }}>
                          {formattedDate} @ {formattedTime}
                        </small>
                      </td>

                      <td style={{ padding: "12px" }}>
                        <div>Guests: {req.guest_count}</div>
                        <small
                          style={{
                            color: req.refreshments ? "#155724" : "#666",
                            fontWeight: req.refreshments ? "bold" : "normal",
                          }}
                        >
                          Refreshments: {req.refreshments ? "Yes" : "No"}
                        </small>
                      </td>

                      <td style={{ padding: "12px", maxWidth: "180px" }}>
                        <small
                          style={{
                            color: "#555",
                            display: "block",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                          title={req.additional_notes || "None"}
                        >
                          {req.additional_notes || "None"}
                        </small>
                      </td>

                      <td style={{ padding: "12px" }}>
                        <span
                          style={{
                            padding: "4px 8px",
                            borderRadius: "4px",
                            fontSize: "12px",
                            fontWeight: "bold",
                            background:
                              req.status === "approved"
                                ? "#d4edda"
                                : req.status === "rejected"
                                  ? "#f8d7da"
                                  : "#fff3cd",
                            color:
                              req.status === "approved"
                                ? "#155724"
                                : req.status === "rejected"
                                  ? "#721c24"
                                  : "#856404",
                          }}
                        >
                          {req.status.toUpperCase()}
                        </span>
                      </td>

                      <td style={{ padding: "12px", textAlign: "right" }}>
                        <div
                          style={{
                            display: "flex",
                            gap: "6px",
                            justifyContent: "flex-end",
                          }}
                        >
                          {req.status !== "approved" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleStatusChange(req.id, "approved")
                              }
                              style={{
                                padding: "6px 12px",
                                cursor: "pointer",
                                borderRadius: "4px",
                                border: "1px solid #28a745",
                                background: "#fff",
                                color: "#28a745",
                                fontWeight: 600,
                              }}
                            >
                              Approve
                            </button>
                          )}

                          {req.status !== "rejected" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleStatusChange(req.id, "rejected")
                              }
                              style={{
                                padding: "6px 12px",
                                cursor: "pointer",
                                borderRadius: "4px",
                                border: "1px solid #dc3545",
                                background: "#fff",
                                color: "#dc3545",
                                fontWeight: 600,
                              }}
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
