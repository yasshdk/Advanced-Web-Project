import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchAdminPrivateScreenings,
  fetchAdminImportedMovies,
  updatePrivateScreeningStatus,
  createPrivateScreeningInvoice,
  fetchPrivateScreeningInvoice,
  sendPrivateScreeningInvoice,
  markPrivateScreeningInvoicePaid,
} from "../../../services/api";
import AdminNavigation from "./AdminNavigation";
import "./AdminPrivateScreenings.css";

const PAGE_SIZE = 10;

function formatDate(dateStr) {
  if (!dateStr) return "Not specified";

  const cleanStr = String(dateStr).split("T")[0];
  const parts = cleanStr.split("-");

  if (parts.length === 3) {
    const [year, month, day] = parts;
    const dateObj = new Date(Number(year), Number(month) - 1, Number(day));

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
  if (!timeStr) return "Not specified";

  const parts = String(timeStr).split(":");
  return parts.length >= 2 ? `${parts[0]}:${parts[1]}` : timeStr;
}

function dateInputValue(value) {
  return value ? String(value).split("T")[0] : "";
}

function Detail({ label, value }) {
  return (
    <div className="private-detail">
      <div className="private-detail-label">{label}</div>
      <div className="private-detail-value">{value ?? "Not specified"}</div>
    </div>
  );
}

function InvoiceInput({ label, ...props }) {
  return (
    <label className="private-invoice-field">
      <span>{label}</span>
      <input {...props} />
    </label>
  );
}

export default function AdminPrivateScreenings() {
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [posterMap, setPosterMap] = useState({});
  const [invoices, setInvoices] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [invoiceLoadingId, setInvoiceLoadingId] = useState(null);
  const [invoiceActionId, setInvoiceActionId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [billDetails, setBillDetails] = useState({});
  const [expandedCards, setExpandedCards] = useState({});

  // --------------------------------------------------
  // LOAD REQUESTS, MOVIES AND EXISTING INVOICES
  // --------------------------------------------------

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

        const requestList = Array.isArray(requestsData) ? requestsData : [];

        setPosterMap(map);
        setRequests(requestList);

        // Load saved invoices from the database.
        const invoiceResults = await Promise.all(
          requestList.map(async (req) => {
            try {
              const result = await fetchPrivateScreeningInvoice(req.id);
              return [req.id, result.invoice];
            } catch (err) {
              if (err.status !== 404) {
                console.error(
                  `Could not load invoice for request #${req.id}:`,
                  err,
                );
              }

              return [req.id, null];
            }
          }),
        );

        if (cancelled) return;

        const invoiceMap = {};

        invoiceResults.forEach(([requestId, invoice]) => {
          if (invoice) {
            invoiceMap[requestId] = invoice;
          }
        });

        setInvoices(invoiceMap);

        // Populate invoice fields from saved database values.
        setBillDetails((previous) => {
          const next = { ...previous };

          requestList.forEach((req) => {
            const savedInvoice = invoiceMap[req.id];

            next[req.id] = {
              ...next[req.id],

              price:
                savedInvoice?.price != null
                  ? String(savedInvoice.price)
                  : (next[req.id]?.price ?? ""),

              vatRate:
                savedInvoice?.vat_rate != null
                  ? String(savedInvoice.vat_rate)
                  : (next[req.id]?.vatRate ?? ""),

              dueDate: savedInvoice?.due_date
                ? dateInputValue(savedInvoice.due_date)
                : (next[req.id]?.dueDate ?? ""),

              screeningDate: savedInvoice?.screening_date
                ? dateInputValue(savedInvoice.screening_date)
                : next[req.id]?.screeningDate ||
                  dateInputValue(req.admin_selected_date) ||
                  dateInputValue(req.preferred_date),

              screeningTime:
                savedInvoice?.screening_time ||
                next[req.id]?.screeningTime ||
                req.admin_selected_start_time ||
                req.preferred_start_time ||
                "",
            };
          });

          return next;
        });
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
        if (!cancelled) setLoading(false);
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  // --------------------------------------------------
  // CARD AND FIELD HELPERS
  // --------------------------------------------------

  function toggleCard(id) {
    setExpandedCards((previous) => ({
      ...previous,
      [id]: !previous[id],
    }));
  }

  function updateBillField(id, field, value) {
    setBillDetails((previous) => ({
      ...previous,
      [id]: {
        ...previous[id],
        [field]: value,
      },
    }));
  }

  function getCateringLabel(type) {
    const labels = {
      none: "No catering",
      refreshments: "Refreshments",
      buffet: "Buffet",
      custom: "Custom catering",
    };

    return labels[type] || type || "Not specified";
  }

  function getRequestStatusClass(status) {
    if (status === "approved") return "private-status-approved";
    if (status === "rejected") return "private-status-rejected";
    return "private-status-pending";
  }

  function formatEuro(value) {
    return Number(value || 0).toLocaleString("fi-FI", {
      style: "currency",
      currency: "EUR",
    });
  }

  function getInvoiceStatus(invoice) {
    return String(invoice?.status || "unsent").toLowerCase();
  }

  function isPaidInvoice(id) {
    return getInvoiceStatus(invoices[id]) === "paid";
  }
  function canSaveInvoice(id) {
    const request = requests.find((req) => req.id === id);
    const bill = billDetails[id] || {};

    if (!request || request.status !== "pending" || invoices[id]) {
      return false;
    }

    const price = Number(bill.price);
    const vatRate = Number(bill.vatRate);

    return (
      bill.price !== "" &&
      bill.price !== undefined &&
      Number.isFinite(price) &&
      price >= 0 &&
      bill.vatRate !== "" &&
      bill.vatRate !== undefined &&
      Number.isFinite(vatRate) &&
      vatRate >= 0 &&
      !!bill.dueDate &&
      !!bill.screeningDate &&
      !!bill.screeningTime
    );
  }

  // --------------------------------------------------
  // APPROVE / REJECT SCREENING REQUEST
  // --------------------------------------------------

  async function handleStatusChange(id, newStatus) {
    setError("");
    setNotice("");

    const request = requests.find((req) => req.id === id);

    if (!request) return;

    if (newStatus === "approved" && !isPaidInvoice(id)) {
      setError("The invoice must be paid before confirming the booking.");
      return;
    }

    setUpdatingId(id);

    try {
      const response = await updatePrivateScreeningStatus(id, {
        status: newStatus,
      });

      setRequests((previous) =>
        previous.map((req) =>
          req.id === id
            ? response.request || { ...req, status: newStatus }
            : req,
        ),
      );

      setNotice(
        newStatus === "approved"
          ? `Request #${id} confirmed. Private showtime created or linked successfully.`
          : `Request #${id} has been declined.`,
      );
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
    } finally {
      setUpdatingId(null);
    }
  }

  // --------------------------------------------------
  // CREATE AND SAVE INVOICE
  // --------------------------------------------------

  const handleCreateInvoice = async (id) => {
    console.log("SAVE INVOICE CLICKED", id);

    setError("");
    setNotice("");

    const request = requests.find((req) => req.id === id);
    const bill = billDetails[id] || {};

    if (!request) {
      setError("Private screening request not found.");
      return;
    }

    if (request.status !== "pending") {
      setError("Only pending requests can have an invoice created.");
      return;
    }

    if (invoices[id]) {
      setError("An invoice already exists for this request.");
      return;
    }

    const price = Number(bill.price);
    const vatRate = Number(bill.vatRate);
    const dueDate = bill.dueDate;

    const screeningDate = bill.screeningDate;
    const screeningTime = bill.screeningTime;

    console.log("INVOICE SCREENING VALUES:", {
      id,
      price,
      vatRate,
      dueDate,
      screeningDate,
      screeningTime,
      bill,
    });

    if (
      bill.price === "" ||
      bill.price === undefined ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      setError("Please enter a valid invoice price.");
      return;
    }

    if (
      bill.vatRate === "" ||
      bill.vatRate === undefined ||
      !Number.isFinite(vatRate) ||
      vatRate < 0
    ) {
      setError("Please enter a valid VAT rate.");
      return;
    }

    if (!dueDate) {
      setError("Please select an invoice due date.");
      return;
    }

    if (!screeningDate || !screeningTime) {
      setError("Please select the screening date and time.");
      return;
    }

    try {
      setInvoiceLoadingId(id);

      const result = await createPrivateScreeningInvoice(id, {
        price,
        vatRate,
        dueDate,
        screeningDate,
        screeningTime,
      });

      const invoice = result.invoice;

      setInvoices((previous) => ({
        ...previous,
        [id]: invoice,
      }));

      setNotice("Invoice created successfully.");
    } catch (err) {
      console.error("CREATE INVOICE ERROR:", err);
      setError(err.message || "Failed to create invoice.");
    } finally {
      setInvoiceLoadingId(null);
    }
  };

  // --------------------------------------------------
  // SEND INVOICE EMAIL
  // --------------------------------------------------

  async function handleSendInvoice(id) {
    setError("");
    setNotice("");

    const invoice = invoices[id];

    if (!invoice) {
      setError("Please save the invoice before sending it.");
      return;
    }

    if (getInvoiceStatus(invoice) !== "unsent") {
      setError("Only unsent invoices can be emailed.");
      return;
    }

    setInvoiceActionId(id);

    try {
      const response = await sendPrivateScreeningInvoice(invoice.id);

      if (response.invoice) {
        setInvoices((previous) => ({
          ...previous,
          [id]: response.invoice,
        }));
      } else {
        setInvoices((previous) => ({
          ...previous,
          [id]: {
            ...previous[id],
            status: "sent",
          },
        }));
      }

      setNotice(
        `Invoice ${invoice.invoice_number} was accepted by the email provider.`,
      );
    } catch (err) {
      if (err.status === 401) {
        navigate("/login");
        return;
      }

      if (err.status === 403) {
        setError("Access denied. Administrator access is required.");
      } else {
        setError(
          err.message ||
            "The invoice email could not be sent. The invoice remains unsent.",
        );
      }
    } finally {
      setInvoiceActionId(null);
    }
  }

  // --------------------------------------------------
  // MARK INVOICE AS PAID
  // --------------------------------------------------

  async function handleMarkInvoicePaid(id) {
    setError("");
    setNotice("");

    const invoice = invoices[id];

    if (!invoice || getInvoiceStatus(invoice) !== "sent") {
      setError("Only sent invoices can be marked as paid.");
      return;
    }

    setInvoiceActionId(id);

    try {
      const response = await markPrivateScreeningInvoicePaid(invoice.id);

      if (response.invoice) {
        setInvoices((previous) => ({
          ...previous,
          [id]: response.invoice,
        }));
      } else {
        setInvoices((previous) => ({
          ...previous,
          [id]: {
            ...previous[id],
            status: "paid",
          },
        }));
      }

      setNotice(`Invoice ${invoice.invoice_number} has been marked as paid.`);
    } catch (err) {
      if (err.status === 401) {
        navigate("/login");
        return;
      }

      if (err.status === 403) {
        setError("Access denied. Administrator access is required.");
      } else {
        setError(err.message || "Failed to mark invoice as paid.");
      }
    } finally {
      setInvoiceActionId(null);
    }
  }

  // --------------------------------------------------
  // PAGINATION
  // --------------------------------------------------

  const totalPages = Math.max(1, Math.ceil(requests.length / PAGE_SIZE));

  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;

  const visibleRequests = requests.slice(startIndex, startIndex + PAGE_SIZE);

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="admin-page private-screenings-page">
      <AdminNavigation />

      <main className="admin-page-content private-screenings-content">
        <h1 className="page-title admin-title">Private Screening Requests</h1>

        <p className="page-subtitle">
          Review requests, choose screening dates and prepare customer invoices.
        </p>

        {error && (
          <div className="state-message error" role="alert">
            {error}
          </div>
        )}

        {notice && (
          <div className="state-message success" role="status">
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
          <>
            <div className="private-screenings-toolbar">
              <strong>
                {requests.length} request{requests.length !== 1 ? "s" : ""}
              </strong>

              <span>
                Page {safePage} of {totalPages}
              </span>
            </div>

            <div className="private-request-list">
              {visibleRequests.map((req) => {
                const titleKey = req.requested_movie_title
                  ? req.requested_movie_title.trim().toLowerCase()
                  : "";

                const posterPath = posterMap[titleKey];

                const posterUrl = posterPath
                  ? `https://image.tmdb.org/t/p/w185${posterPath}`
                  : null;

                const bill = billDetails[req.id] || {};
                const invoice = invoices[req.id];
                const invoiceStatus = getInvoiceStatus(invoice);

                const isPaid = invoiceStatus === "paid";
                const isSent = invoiceStatus === "sent";
                const hasInvoice = !!invoice;

                const isApproved = req.status === "approved";
                const isRejected = req.status === "rejected";
                const expanded = !!expandedCards[req.id];

                const isInvoiceBusy =
                  invoiceActionId === req.id || invoiceLoadingId === req.id;

                const screeningDate =
                  bill.screeningDate ||
                  dateInputValue(req.admin_selected_date) ||
                  dateInputValue(req.preferred_date);

                const screeningTime =
                  bill.screeningTime ||
                  req.admin_selected_start_time ||
                  req.preferred_start_time ||
                  "";

                const price = Number(bill.price || 0);
                const vatRate = Number(bill.vatRate || 0);
                const vatAmount = Math.round(price * vatRate) / 100;
                const total = price + vatAmount;

                const invoiceLocked = hasInvoice || isPaid;

                return (
                  <article
                    key={req.id}
                    className={`private-request-card ${
                      expanded ? "expanded" : ""
                    }`}
                  >
                    {/* COMPACT CARD HEADER */}

                    <button
                      type="button"
                      className="private-card-toggle"
                      onClick={() => toggleCard(req.id)}
                      aria-expanded={expanded}
                    >
                      <div className="private-card-summary">
                        {posterUrl ? (
                          <img
                            src={posterUrl}
                            alt=""
                            className="private-card-poster"
                          />
                        ) : (
                          <div className="private-card-no-poster">
                            No poster
                          </div>
                        )}

                        <div className="private-card-summary-text">
                          <div className="private-card-number">
                            REQUEST #{req.id}
                          </div>

                          <div className="private-card-customer">
                            {req.company_name ||
                              req.contact_person ||
                              "Customer"}
                          </div>

                          <div className="private-card-movie">
                            {req.requested_movie_title || "Custom Request"}
                            {" · "}
                            {formatDate(
                              invoice?.screening_date ||
                                req.admin_selected_date ||
                                req.preferred_date,
                            )}
                            {" · "}
                            {formatTime(
                              invoice?.screening_time ||
                                req.admin_selected_start_time ||
                                req.preferred_start_time,
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="private-card-header-right">
                        <span
                          className={`private-status-badge ${getRequestStatusClass(
                            req.status,
                          )}`}
                        >
                          {req.status || "pending"}
                        </span>

                        <span
                          className={`private-invoice-badge ${
                            isPaid
                              ? "private-invoice-paid"
                              : isSent
                                ? "private-invoice-sent"
                                : "private-invoice-unsent"
                          }`}
                        >
                          {isPaid ? "Paid" : isSent ? "Sent" : "Unsent"}
                        </span>

                        <span className="private-card-chevron">
                          {expanded ? "−" : "+"}
                        </span>
                      </div>
                    </button>

                    {/* EXPANDED CARD CONTENT */}

                    {expanded && (
                      <div className="private-card-content">
                        <div className="private-details-grid">
                          {/* CUSTOMER */}

                          <section className="private-info-section">
                            <h3 className="private-section-heading">
                              CUSTOMER
                            </h3>

                            <Detail
                              label="Company"
                              value={req.company_name || "Independent Group"}
                            />
                            <Detail label="Y-tunnus" value={req.y_tunnus} />
                            <Detail
                              label="Contact person"
                              value={req.contact_person}
                            />
                            <Detail label="Email" value={req.email} />
                            <Detail label="Phone" value={req.phone} />
                          </section>

                          {/* SCREENING */}

                          <section className="private-info-section">
                            <h3 className="private-section-heading">
                              SCREENING
                            </h3>

                            <div className="private-movie-display">
                              {posterUrl ? (
                                <img
                                  src={posterUrl}
                                  alt={
                                    req.requested_movie_title || "Movie poster"
                                  }
                                  className="private-detail-poster"
                                />
                              ) : (
                                <div className="private-detail-no-poster">
                                  No poster
                                </div>
                              )}

                              <strong>
                                {req.requested_movie_title || "Custom Request"}
                              </strong>
                            </div>

                            <Detail label="Location" value={req.location} />
                            <Detail
                              label="Auditorium"
                              value={req.auditorium_name || req.auditorium_id}
                            />
                            <Detail label="Guests" value={req.guest_count} />

                            <div className="private-original-request">
                              <div className="private-original-heading">
                                CUSTOMER'S ORIGINAL REQUEST
                              </div>

                              <Detail
                                label="Requested date"
                                value={formatDate(req.preferred_date)}
                              />
                              <Detail
                                label="Requested start time"
                                value={formatTime(req.preferred_start_time)}
                              />
                              <Detail
                                label="Early date requested"
                                value={req.early_date_requested ? "Yes" : "No"}
                              />
                            </div>
                          </section>

                          {/* CATERING */}

                          <section className="private-info-section">
                            <h3 className="private-section-heading">
                              CATERING
                            </h3>

                            <Detail
                              label="Catering type"
                              value={getCateringLabel(req.catering_type)}
                            />
                            <Detail
                              label="Refreshments requested"
                              value={req.refreshments ? "Yes" : "No"}
                            />
                            <Detail
                              label="Additional notes"
                              value={
                                req.additional_notes || "No additional notes"
                              }
                            />
                          </section>
                        </div>

                        {/* ADMIN SELECTED DATE AND TIME */}

                        <section className="private-admin-date-section">
                          <h3>ADMIN SELECTED SCREENING DATE AND TIME</h3>

                          <p>
                            Keep or change the customer's requested date, or
                            choose a date if none was requested.
                          </p>

                          <div className="private-date-input-grid">
                            <InvoiceInput
                              label="Final screening date"
                              type="date"
                              disabled={invoiceLocked}
                              value={screeningDate}
                              onChange={(event) =>
                                updateBillField(
                                  req.id,
                                  "screeningDate",
                                  event.target.value,
                                )
                              }
                            />

                            <InvoiceInput
                              label="Final screening start time"
                              type="time"
                              disabled={invoiceLocked}
                              value={screeningTime}
                              onChange={(event) =>
                                updateBillField(
                                  req.id,
                                  "screeningTime",
                                  event.target.value,
                                )
                              }
                            />
                          </div>
                        </section>

                        <div
                          style={{
                            fontSize: "13px",
                            color: "#b45309",
                            marginBottom: "10px",
                          }}
                        >
                          <strong>Invoice form check:</strong>
                          <pre>
                            {JSON.stringify(
                              {
                                price: bill.price,
                                vatRate: bill.vatRate,
                                dueDate: bill.dueDate,
                                screeningDate,
                                screeningTime,
                                canSave: canSaveInvoice(req.id),
                              },
                              null,
                              2,
                            )}
                          </pre>
                        </div>

                        {/* INVOICE SECTION */}

                        <section className="private-invoice-section">
                          <div className="private-invoice-toolbar">
                            <div>
                              <strong>Invoice</strong>

                              <span>
                                Status:{" "}
                                {isPaid ? "Paid" : isSent ? "Sent" : "Unsent"}
                              </span>

                              {invoice?.invoice_number && (
                                <span>
                                  Invoice number: {invoice.invoice_number}
                                </span>
                              )}
                            </div>

                            {req.status === "pending" && !hasInvoice && (
                              <button
                                type="button"
                                className="private-send-bill-button"
                                disabled={
                                  isInvoiceBusy || !canSaveInvoice(req.id)
                                }
                                onClick={() => handleCreateInvoice(req.id)}
                              >
                                {isInvoiceBusy ? "Saving..." : "Save Invoice"}
                              </button>
                            )}

                            {hasInvoice && invoiceStatus === "unsent" && (
                              <button
                                type="button"
                                className="private-send-bill-button"
                                disabled={isInvoiceBusy}
                                onClick={() => handleSendInvoice(req.id)}
                              >
                                {isInvoiceBusy ? "Sending..." : "Send Bill"}
                              </button>
                            )}

                            {isSent && (
                              <button
                                type="button"
                                className="private-send-bill-button"
                                disabled={isInvoiceBusy}
                                onClick={() => handleMarkInvoicePaid(req.id)}
                              >
                                {isInvoiceBusy ? "Updating..." : "Mark as Paid"}
                              </button>
                            )}

                            {isPaid && (
                              <span className="private-approved-message">
                                Invoice paid
                              </span>
                            )}
                          </div>

                          <details className="private-invoice-details">
                            <summary>Expand / collapse invoice preview</summary>

                            <div className="private-invoice-paper">
                              {/* INVOICE HEADER */}

                              <div className="private-invoice-header">
                                <div>
                                  <div className="private-invoice-brand">
                                    RIO THEATERS
                                  </div>
                                  <div className="private-invoice-tagline">
                                    PRIVATE SCREENING SERVICES
                                  </div>
                                </div>

                                <div className="private-invoice-heading">
                                  <div>LASKU</div>
                                  <span>PRIVATE SCREENING</span>
                                </div>
                              </div>

                              {/* CUSTOMER DETAILS */}

                              <div className="private-invoice-customer">
                                <h4>Customer details</h4>

                                <Detail
                                  label="Company"
                                  value={
                                    req.company_name || "Independent Group"
                                  }
                                />
                                <Detail label="Y-tunnus" value={req.y_tunnus} />
                                <Detail
                                  label="Contact person"
                                  value={req.contact_person}
                                />
                                <Detail label="Email" value={req.email} />
                              </div>

                              {/* SCREENING DETAILS */}

                              <div className="private-invoice-screening">
                                <h4>Screening details</h4>

                                <Detail
                                  label="Movie"
                                  value={req.requested_movie_title}
                                />
                                <Detail label="Location" value={req.location} />
                                <Detail
                                  label="Auditorium"
                                  value={
                                    req.auditorium_name || req.auditorium_id
                                  }
                                />
                                <Detail
                                  label="Screening date"
                                  value={formatDate(screeningDate)}
                                />
                                <Detail
                                  label="Start time"
                                  value={formatTime(screeningTime)}
                                />
                                <Detail
                                  label="Guests"
                                  value={req.guest_count}
                                />
                              </div>

                              {/* INVOICE INPUTS */}

                              <h4 className="private-invoice-details-heading">
                                Invoice details
                              </h4>

                              {hasInvoice && (
                                <p className="private-paid-message">
                                  This invoice has been saved. Its details are
                                  locked.
                                </p>
                              )}

                              <div className="private-invoice-input-grid">
                                <InvoiceInput
                                  label="Price excluding VAT (€)"
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  placeholder="0.00"
                                  disabled={invoiceLocked}
                                  value={bill.price ?? ""}
                                  onChange={(event) =>
                                    updateBillField(
                                      req.id,
                                      "price",
                                      event.target.value,
                                    )
                                  }
                                />

                                <label className="private-invoice-field">
                                  <span>VAT rate / ALV</span>

                                  <select
                                    disabled={invoiceLocked}
                                    value={bill.vatRate ?? ""}
                                    onChange={(event) =>
                                      updateBillField(
                                        req.id,
                                        "vatRate",
                                        event.target.value,
                                      )
                                    }
                                  >
                                    <option value="">Select VAT</option>
                                    <option value="25.5">25.5%</option>
                                    <option value="14">14%</option>
                                    <option value="10">10%</option>
                                    <option value="0">0%</option>
                                  </select>
                                </label>

                                <InvoiceInput
                                  label="Due date / Eräpäivä"
                                  type="date"
                                  disabled={invoiceLocked}
                                  value={bill.dueDate ?? ""}
                                  onChange={(event) =>
                                    updateBillField(
                                      req.id,
                                      "dueDate",
                                      event.target.value,
                                    )
                                  }
                                />
                              </div>

                              {/* PRICE SUMMARY */}

                              <div className="private-invoice-total">
                                <div>
                                  <span>Net price / Veroton</span>
                                  <strong>{formatEuro(price)}</strong>
                                </div>

                                <div>
                                  <span>VAT / ALV ({bill.vatRate || 0}%)</span>
                                  <strong>{formatEuro(vatAmount)}</strong>
                                </div>

                                <div className="private-invoice-grand-total">
                                  <strong>TOTAL / YHTEENSÄ</strong>
                                  <strong>{formatEuro(total)}</strong>
                                </div>
                              </div>

                              {/* PAYMENT DETAILS */}

                              <div className="private-payment-details">
                                <strong>Payment details</strong>
                                <p>
                                  Bank account: DEMO PLACEHOLDER – NOT VALID FOR
                                  PAYMENT
                                </p>
                                <p>Due date: {formatDate(bill.dueDate)}</p>
                              </div>

                              <p className="private-invoice-notice">
                                {hasInvoice
                                  ? "This invoice has been saved in the database."
                                  : "Preview only. Save the invoice to store its details in the database."}
                              </p>
                            </div>
                          </details>
                        </section>

                        {/* REQUEST ACTIONS */}

                        <div className="private-request-actions">
                          {req.status === "pending" && (
                            <>
                              <button
                                type="button"
                                className="private-decline-button"
                                disabled={updatingId === req.id}
                                onClick={() =>
                                  handleStatusChange(req.id, "rejected")
                                }
                              >
                                Decline
                              </button>

                              {isPaid ? (
                                <button
                                  type="button"
                                  className="private-confirm-button"
                                  disabled={updatingId === req.id}
                                  onClick={() =>
                                    handleStatusChange(req.id, "approved")
                                  }
                                >
                                  {updatingId === req.id
                                    ? "Updating..."
                                    : "Confirm Booking"}
                                </button>
                              ) : (
                                <span className="private-approved-message">
                                  Awaiting invoice payment before booking
                                  confirmation.
                                </span>
                              )}
                            </>
                          )}

                          {isApproved && (
                            <span className="private-approved-message">
                              This booking is confirmed.
                            </span>
                          )}

                          {isRejected && (
                            <span className="private-rejected-message">
                              This request has been declined.
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* PAGINATION */}

            {totalPages > 1 && (
              <div className="private-pagination">
                <button
                  type="button"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage((page) => page - 1)}
                >
                  Previous
                </button>

                <span>
                  Page {safePage} / {totalPages}
                </span>

                <button
                  type="button"
                  disabled={safePage === totalPages}
                  onClick={() => setCurrentPage((page) => page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
