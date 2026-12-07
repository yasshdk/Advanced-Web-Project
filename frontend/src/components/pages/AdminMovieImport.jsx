import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  fetchAdminMovieCandidates,
  fetchAdminImportedMovies,
  importAdminMovie,
} from "../../../services/api";

import AdminNavigation from "./AdminNavigation";

const DEFAULT_PRICE = "12.50";

const AGE_CLASSIFICATIONS = ["S", "7", "12", "16", "18"];

function getWarningKey(warning) {
  if (typeof warning === "string") return warning;

  return String(
    warning.id ??
      warning.code ??
      warning.nameFi ??
      warning.name ??
      warning.type ??
      JSON.stringify(warning),
  );
}

function getWarningLabel(warning) {
  if (typeof warning === "string") return warning;

  return (
    warning.nameFi ||
    warning.name ||
    warning.descriptionFi ||
    warning.description ||
    warning.type ||
    "Unknown warning"
  );
}

export default function AdminMovieImport() {
  const navigate = useNavigate();

  const [category, setCategory] = useState("on-screen");
  const [candidates, setCandidates] = useState([]);
  const [importedMovies, setImportedMovies] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [pricing, setPricing] = useState({});
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [classifications, setClassifications] = useState({});
  const [warningsByMovie, setWarningsByMovie] = useState({});
  const [customWarnings, setCustomWarnings] = useState({});

  const importedIds = useMemo(
    () =>
      new Set(importedMovies.map((movie) => Number(movie.tmdb_id || movie.id))),
    [importedMovies],
  );

  useEffect(() => {
    let cancelled = false;

    async function loadImportedMovies() {
      try {
        const result = await fetchAdminImportedMovies();

        if (!cancelled) {
          setImportedMovies(
            Array.isArray(result) ? result : result?.movies || [],
          );
        }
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

        setError(err.message || "Could not load imported movies.");
      }
    }

    loadImportedMovies();

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  useEffect(() => {
    let cancelled = false;

    async function loadCandidates() {
      setLoading(true);
      setError("");
      setNotice("");
      setSelectedIds([]);

      try {
        const movies = await fetchAdminMovieCandidates(category);

        if (!cancelled) {
          setCandidates(movies);
          setClassifications((previous) => {
            const next = { ...previous };

            movies.forEach((movie) => {
              if (!(movie.id in next)) {
                next[movie.id] = movie.finnish_certification || "";
              }
            });

            return next;
          });

          setWarningsByMovie((previous) => {
            const next = { ...previous };

            movies.forEach((movie) => {
              if (!(movie.id in next)) {
                next[movie.id] = Array.isArray(movie.kavi_data?.warnings)
                  ? movie.kavi_data.warnings
                  : [];
              }
            });

            return next;
          });

          setPricing((previous) => {
            const next = { ...previous };

            movies.forEach((movie) => {
              if (!next[movie.id]) {
                next[movie.id] = {
                  originalPrice: DEFAULT_PRICE,
                  increaseEnabled: false,
                };
              }
            });

            return next;
          });
        }
      } catch (err) {
        if (!cancelled) {
          if (err.status === 401) {
            navigate("/login");
          } else if (err.status === 403) {
            setError("Access denied. Administrator access is required.");
          } else {
            setError(err.message || "Could not load TMDB candidates.");
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadCandidates();

    return () => {
      cancelled = true;
    };
  }, [category, navigate]);

  function toggleSelection(movieId) {
    setSelectedIds((previous) =>
      previous.includes(movieId)
        ? previous.filter((id) => id !== movieId)
        : [...previous, movieId],
    );
  }

  function updatePricing(movieId, field, value) {
    setPricing((previous) => ({
      ...previous,
      [movieId]: {
        ...(previous[movieId] || {
          originalPrice: DEFAULT_PRICE,
          increaseEnabled: false,
        }),
        [field]: value,
      },
    }));
  }

  function updateClassification(movieId, value) {
    setClassifications((previous) => ({
      ...previous,
      [movieId]: value,
    }));
  }

  function updateWarnings(movieId, selectedKeys, availableWarnings) {
    const selectedWarnings = availableWarnings.filter((warning) =>
      selectedKeys.includes(getWarningKey(warning)),
    );

    setWarningsByMovie((previous) => ({
      ...previous,
      [movieId]: selectedWarnings,
    }));
  }

  function addCustomWarning(movieId) {
    const value = (customWarnings[movieId] || "").trim();

    if (!value) return;

    setWarningsByMovie((previous) => {
      const current = previous[movieId] || [];

      if (
        current.some(
          (warning) =>
            getWarningLabel(warning).toLowerCase() === value.toLowerCase(),
        )
      ) {
        return previous;
      }

      return {
        ...previous,
        [movieId]: [...current, value],
      };
    });

    setCustomWarnings((previous) => ({
      ...previous,
      [movieId]: "",
    }));
  }

  async function handleImportSelected() {
    const selectedMovies = candidates.filter((movie) =>
      selectedIds.includes(movie.id),
    );

    if (selectedMovies.length === 0) {
      setError("Select at least one movie to import.");
      return;
    }

    for (const movie of selectedMovies) {
      const price = Number(pricing[movie.id]?.originalPrice);

      if (!Number.isFinite(price) || price <= 0) {
        setError(`Enter a valid ticket price for "${movie.title}".`);
        return;
      }
    }

    setImporting(true);
    setError("");
    setNotice("");

    const successfulImports = [];
    const failedImports = [];

    for (const movie of selectedMovies) {
      try {
        const result = await importAdminMovie({
          tmdbId: movie.id,
          category,
          originalPrice: pricing[movie.id].originalPrice,
          increaseEnabled: pricing[movie.id].increaseEnabled,
          finnishCertification: classifications[movie.id] || null,
          contentWarnings: warningsByMovie[movie.id] || [],
        });
        successfulImports.push(result.movie);
      } catch (err) {
        if (err.status === 401) {
          navigate("/login");
          setImporting(false);
          return;
        }

        failedImports.push({
          title: movie.title,
          message: err.message,
        });
      }
    }

    if (successfulImports.length > 0) {
      setImportedMovies((previous) => {
        const byId = new Map(
          previous.map((movie) => [Number(movie.tmdb_id || movie.id), movie]),
        );

        successfulImports.forEach((movie) => {
          byId.set(Number(movie.tmdb_id), movie);
        });

        return Array.from(byId.values());
      });

      const successfulIds = successfulImports.map((movie) =>
        Number(movie.tmdb_id),
      );

      setSelectedIds((previous) =>
        previous.filter((id) => !successfulIds.includes(Number(id))),
      );
    }

    if (failedImports.length === 0) {
      setNotice(`${successfulImports.length} movie(s) imported successfully.`);
    } else {
      setError(
        `${successfulImports.length} imported successfully. Failed: ` +
          failedImports
            .map((item) => `${item.title}: ${item.message}`)
            .join(" | "),
      );
    }

    setImporting(false);
  }

  const selectedCount = selectedIds.length;

  return (
    <div className="admin-page">
      <AdminNavigation />

      <main className="admin-page-content">
        <h1 className="page-title admin-title">Movie Import</h1>

        <p className="page-subtitle">
          Choose which TMDB movies your cinema wants to make available. Only
          imported movies appear in the public movie listings.
        </p>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "24px",
          }}
        >
          <button
            type="button"
            className={`btn ${
              category === "on-screen" ? "btn-primary" : "btn-outline-primary"
            }`}
            onClick={() => setCategory("on-screen")}
            disabled={category === "on-screen"}
          >
            Now Playing
          </button>

          <button
            type="button"
            className={`btn ${
              category === "upcoming" ? "btn-primary" : "btn-outline-primary"
            }`}
            onClick={() => setCategory("upcoming")}
            disabled={category === "upcoming"}
          >
            Upcoming
          </button>
        </div>

        <div className="card-panel" style={{ marginBottom: "24px" }}>
          <h3>Import settings</h3>

          <p>
            Default original ticket price: €{DEFAULT_PRICE}. You can change the
            price separately for each movie.
          </p>

          <p>
            The optional increase adds 15% to the original ticket price. The
            backend calculates the final price.
          </p>

          <p>
            Already imported movies: <strong>{importedMovies.length}</strong>
          </p>
        </div>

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
          <div className="state-message">Loading TMDB candidates...</div>
        ) : candidates.length === 0 ? (
          <div className="state-message">
            No TMDB candidates were returned for this category.
          </div>
        ) : (
          <>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
                marginBottom: "20px",
              }}
            >
              <h2>
                {category === "upcoming"
                  ? "Upcoming candidates"
                  : "Now-playing candidates"}
              </h2>

              <button
                type="button"
                className="btn btn-success"
                onClick={handleImportSelected}
                disabled={importing || selectedCount === 0}
              >
                {importing
                  ? "Importing..."
                  : `Import selected (${selectedCount})`}
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "20px",
              }}
            >
              {candidates.map((movie) => {
                const isImported = importedIds.has(Number(movie.id));
                const isSelected = selectedIds.includes(movie.id);

                const moviePricing = pricing[movie.id] || {
                  originalPrice: DEFAULT_PRICE,
                  increaseEnabled: false,
                };

                const price = Number(moviePricing.originalPrice);
                const previewPrice =
                  Number.isFinite(price) && price > 0
                    ? (
                        Math.round(
                          price *
                            100 *
                            (moviePricing.increaseEnabled ? 1.15 : 1),
                        ) / 100
                      ).toFixed(2)
                    : "—";

                const availableWarnings = [
                  ...(Array.isArray(movie.kavi_data?.warnings)
                    ? movie.kavi_data.warnings
                    : []),
                  ...(warningsByMovie[movie.id] || []),
                ];

                const uniqueWarnings = Array.from(
                  new Map(
                    availableWarnings.map((warning) => [
                      getWarningKey(warning),
                      warning,
                    ]),
                  ).values(),
                );

                return (
                  <article
                    key={movie.id}
                    className="card-panel"
                    style={{
                      opacity: isImported ? 0.65 : 1,
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    {movie.poster_path ? (
                      <div
                        style={{
                          position: "relative",
                          width: "100%",
                          maxWidth: "220px",
                          alignSelf: "center",
                        }}
                      >
                        <img
                          src={`https://image.tmdb.org/t/p/w342${movie.poster_path}`}
                          alt={`${movie.title} poster`}
                          loading="lazy"
                          style={{
                            width: "100%",
                            borderRadius: "8px",
                            display: "block",
                          }}
                        />

                        <span
                          style={{
                            position: "absolute",
                            top: "10px",
                            left: "10px",
                            backgroundColor: "#ffc107",
                            color: "#000",
                            padding: "6px 10px",
                            borderRadius: "6px",
                            fontWeight: "bold",
                            fontSize: "14px",
                          }}
                        >
                          {movie.finnish_certification ||
                            "Age rating unavailable"}
                        </span>
                      </div>
                    ) : (
                      <div
                        style={{
                          minHeight: "120px",
                          display: "grid",
                          placeItems: "center",
                        }}
                      >
                        No poster available
                      </div>
                    )}

                    <h3>{movie.title}</h3>

                    <p>Release date: {movie.release_date || "Not available"}</p>

                    <p>
                      {movie.overview
                        ? `${movie.overview.slice(0, 180)}${
                            movie.overview.length > 180 ? "..." : ""
                          }`
                        : "No overview available."}
                    </p>

                    {isImported ? (
                      <strong>Already imported</strong>
                    ) : (
                      <>
                        <label>
                          Finnish age classification
                          <select
                            value={classifications[movie.id] || ""}
                            onChange={(event) =>
                              updateClassification(movie.id, event.target.value)
                            }
                            style={{
                              display: "block",
                              width: "100%",
                              marginTop: "6px",
                            }}
                          >
                            <option value="">Select age classification</option>

                            {AGE_CLASSIFICATIONS.map((rating) => (
                              <option key={rating} value={rating}>
                                {rating}
                              </option>
                            ))}
                          </select>
                        </label>

                        <div>
                          <strong>Content warnings</strong>

                          {uniqueWarnings.length > 0 ? (
                            uniqueWarnings.map((warning) => {
                              const warningKey = getWarningKey(warning);
                              const isChecked = (
                                warningsByMovie[movie.id] || []
                              ).some(
                                (selected) =>
                                  getWarningKey(selected) === warningKey,
                              );

                              return (
                                <label
                                  key={warningKey}
                                  style={{ display: "block" }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(event) => {
                                      const current =
                                        warningsByMovie[movie.id] || [];

                                      const selectedKeys = event.target.checked
                                        ? [
                                            ...current.map(getWarningKey),
                                            warningKey,
                                          ]
                                        : current
                                            .map(getWarningKey)
                                            .filter(
                                              (key) => key !== warningKey,
                                            );

                                      updateWarnings(
                                        movie.id,
                                        selectedKeys,
                                        uniqueWarnings,
                                      );
                                    }}
                                  />
                                  {getWarningLabel(warning)}
                                </label>
                              );
                            })
                          ) : (
                            <p>No KAVI warnings available.</p>
                          )}
                        </div>

                        <label>
                          Add a custom warning
                          <input
                            type="text"
                            value={customWarnings[movie.id] || ""}
                            onChange={(event) =>
                              setCustomWarnings((previous) => ({
                                ...previous,
                                [movie.id]: event.target.value,
                              }))
                            }
                            placeholder="Enter a warning"
                            style={{
                              display: "block",
                              width: "100%",
                              marginTop: "6px",
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          className="btn btn-dark btn-sm add-warning-btn"
                          onClick={() => addCustomWarning(movie.id)}
                        >
                          <i className="bi bi-plus-circle me-2"></i>
                          Add warning
                        </button>
                        <label>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelection(movie.id)}
                          />{" "}
                          Select this movie
                        </label>

                        <label>
                          Original ticket price (€)
                          <input
                            type="number"
                            min="0.01"
                            max="99999999.99"
                            step="0.01"
                            value={moviePricing.originalPrice}
                            onChange={(event) =>
                              updatePricing(
                                movie.id,
                                "originalPrice",
                                event.target.value,
                              )
                            }
                            style={{
                              display: "block",
                              width: "100%",
                              marginTop: "6px",
                            }}
                          />
                        </label>

                        <label>
                          <input
                            type="checkbox"
                            checked={moviePricing.increaseEnabled}
                            onChange={(event) =>
                              updatePricing(
                                movie.id,
                                "increaseEnabled",
                                event.target.checked,
                              )
                            }
                          />{" "}
                          Apply 15% price increase
                        </label>

                        <p>
                          Preview final price: <strong>€{previewPrice}</strong>
                        </p>
                      </>
                    )}
                  </article>
                );
              })}
            </div>

            <div style={{ marginTop: "24px" }}>
              <button
                type="button"
                className="btn btn-success"
                onClick={handleImportSelected}
                disabled={importing || selectedCount === 0}
              >
                {importing
                  ? "Importing..."
                  : `Import selected (${selectedCount})`}
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
