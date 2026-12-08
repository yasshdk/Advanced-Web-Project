import React, { useEffect, useState } from "react";
import AdminNavigation from "./AdminNavigation";
import {
  fetchAdminBusinessRules,
  updateAdminBusinessRules,
} from "../../../services/api"; // Adjust this path if your API file is elsewhere.

export default function BusinessRules() {
  const [rules, setRules] = useState({
    maxSeatsPerBooking: 6,
    seatHoldDuration: 3,
    checkoutHoldDuration: 10,
    childDiscount: 20,
    standardTicketPrice: 12,
    maxUnpaidReservations: 6,
    reservationClosureHours: 4,
    schedulingWindowDays: 14,
    screeningBufferMinutes: 15,
    orphanSeatBypassPercentage: 85,
    commercialBufferMinutes: 12,
    premiereSurcharge: 15,
    loyaltyReward: 10,
    loyaltyDiscountPercentage: 50,
    businessTimeZone: "Europe/Helsinki",
    christmasMode: false,
  });

  const [isEditing, setIsEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const loadRules = async () => {
      try {
        setIsLoading(true);

        const data = await fetchAdminBusinessRules();

        if (data.rules) {
          setRules(data.rules);
        }
      } catch (error) {
        setMessage(error.message || "Failed to load business rules.");
        setMessageType("danger");
      } finally {
        setIsLoading(false);
      }
    };

    loadRules();
  }, []);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;

    setRules((previous) => ({
      ...previous,
      [name]:
        type === "checkbox"
          ? checked
          : type === "number"
            ? value === ""
              ? ""
              : Number(value)
            : value,
    }));

    setMessage("");
  };

  const handleButtonClick = async () => {
    if (!isEditing) {
      setIsEditing(true);
      setMessage("");
      return;
    }

    const numericFields = [
      "maxSeatsPerBooking",
      "seatHoldDuration",
      "checkoutHoldDuration",
      "childDiscount",
      "premiereSurcharge",
      "standardTicketPrice",
      "maxUnpaidReservations",
      "reservationClosureHours",
      "schedulingWindowDays",
      "screeningBufferMinutes",
      "commercialBufferMinutes",
      "orphanSeatBypassPercentage",
      "loyaltyReward",
      "loyaltyDiscountPercentage",
    ];

    const hasInvalidNumbers = numericFields.some(
      (field) => rules[field] === "" || !Number.isFinite(rules[field]),
    );

    if (hasInvalidNumbers || !rules.businessTimeZone.trim()) {
      setMessage("Please enter valid values for all fields.");
      setMessageType("danger");
      return;
    }

    try {
      setIsSaving(true);
      setMessage("");

      const data = await updateAdminBusinessRules(rules);

      if (data.rules) {
        setRules(data.rules);
      }

      setIsEditing(false);
      setMessage(data.message || "Business rules saved successfully.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message || "Failed to save business rules.");
      setMessageType("danger");
    } finally {
      setIsSaving(false);
    }
  };

  const numberInput = (label, name, min = "0", step = "1", suffix = "") => (
    <div className="mb-3">
      <label htmlFor={name} className="form-label fw-semibold">
        {label}
      </label>

      <div className="input-group">
        <input
          id={name}
          name={name}
          type="number"
          className="form-control"
          min={min}
          step={step}
          value={rules[name]}
          onChange={handleChange}
          disabled={!isEditing || isSaving || isLoading}
          required
        />

        {suffix && <span className="input-group-text">{suffix}</span>}
      </div>
    </div>
  );

  const textInput = (label, name) => (
    <div className="mb-3">
      <label htmlFor={name} className="form-label fw-semibold">
        {label}
      </label>

      <input
        id={name}
        name={name}
        type="text"
        className="form-control"
        value={rules[name]}
        onChange={handleChange}
        disabled={!isEditing || isSaving || isLoading}
        required
      />
    </div>
  );

  const sectionCard = (title, subtitle, icon, children) => (
    <div className="col-12 col-xl-6">
      <div className="card business-rules-card h-100">
        <div className="card-header py-3">
          <h2 className="h5 fw-bold mb-1">
            <i className={`bi ${icon} me-2`}></i>
            {title}
          </h2>

          <small>{subtitle}</small>
        </div>

        <div className="card-body p-4">{children}</div>
      </div>
    </div>
  );

  return (
    <div className="admin-page">
      <AdminNavigation />

      <main className="admin-page-content">
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3">
          <div>
            <h1 className="page-title admin-title">Business Rules</h1>

            <p className="page-subtitle">
              Manage your cinema's booking, pricing and scheduling policies.
            </p>
          </div>

          <span className="badge business-rules-badge fs-6 px-3 py-2">
            Administrator Settings
          </span>
        </div>

        {isLoading ? (
          <div className="text-center py-5">
            <div className="spinner-border" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
            <p className="mt-2">Loading business rules...</p>
          </div>
        ) : (
          <>
            <form onSubmit={(event) => event.preventDefault()}>
              <div className="row g-4">
                {sectionCard(
                  "Booking Rules",
                  "Control seat selection and booking limits.",
                  "bi-ticket-perforated",
                  <>
                    {numberInput(
                      "Maximum Seats Per Booking",
                      "maxSeatsPerBooking",
                      "1",
                    )}

                    {numberInput(
                      "Seat Hold Duration",
                      "seatHoldDuration",
                      "1",
                      "1",
                      "minutes",
                    )}

                    {numberInput(
                      "Checkout Hold Duration",
                      "checkoutHoldDuration",
                      "1",
                      "1",
                      "minutes",
                    )}

                    {numberInput(
                      "Orphan Seat Prevention Bypass",
                      "orphanSeatBypassPercentage",
                      "0",
                      "1",
                      "%",
                    )}

                    {numberInput("Loyalty Reward count", "loyaltyReward", "0")}

                    {numberInput(
                      "Loyalty Discount Percentage",
                      "loyaltyDiscountPercentage",
                      "0",
                      "0.01",
                      "%",
                    )}
                  </>,
                )}

                {sectionCard(
                  "Pricing Rules",
                  "Configure ticket prices and discounts.",
                  "bi-currency-euro",
                  <>
                    {numberInput(
                      "Standard Ticket Price",
                      "standardTicketPrice",
                      "0",
                      "0.01",
                      "€",
                    )}

                    {numberInput(
                      "Child Discount",
                      "childDiscount",
                      "0",
                      "1",
                      "%",
                    )}

                    {numberInput(
                      "Premiere Surcharge",
                      "premiereSurcharge",
                      "0",
                      "0.1",
                      "%",
                    )}
                  </>,
                )}

                {sectionCard(
                  "Reservation Rules",
                  "Manage reservation limits and closure times.",
                  "bi-calendar-check",
                  <>
                    {numberInput(
                      "Maximum Unpaid Reservations",
                      "maxUnpaidReservations",
                      "0",
                    )}

                    {numberInput(
                      "Reservation Closure Before Showtime",
                      "reservationClosureHours",
                      "0",
                      "1",
                      "hours",
                    )}
                  </>,
                )}

                {sectionCard(
                  "Showtime Rules",
                  "Control regular showtime scheduling and auditorium timing.",
                  "bi-clock-history",
                  <>
                    {textInput("Business Time Zone", "businessTimeZone")}

                    {numberInput(
                      "Scheduling Window",
                      "schedulingWindowDays",
                      "1",
                      "1",
                      "days",
                    )}

                    {numberInput(
                      "Screening Buffer",
                      "screeningBufferMinutes",
                      "0",
                      "1",
                      "minutes",
                    )}
                    {numberInput(
                      "Commercial Buffer",
                      "commercialBufferMinutes",
                      "0",
                      "1",
                      "minutes",
                    )}

                    <div className="alert alert-info mb-0 small">
                      <i className="bi bi-info-circle me-2"></i>
                      The screening buffer is added to the movie runtime when
                      calculating the auditorium reservation end time.
                    </div>
                  </>,
                )}
                {sectionCard(
                  "Special Effects",
                  "Control seasonal decorations and visual effects.",
                  "bi-stars",
                  <>
                    <div className="d-flex justify-content-between align-items-center gap-3">
                      <div>
                        <label
                          htmlFor="christmasMode"
                          className="form-label fw-semibold mb-1"
                        >
                          Christmas Decorations
                        </label>
                        <p className="text-muted small mb-0">
                          Enable or disable falling snow and Christmas lights.
                        </p>
                      </div>

                      <div className="form-check form-switch">
                        <input
                          id="christmasMode"
                          name="christmasMode"
                          type="checkbox"
                          className="form-check-input"
                          role="switch"
                          checked={Boolean(rules.christmasMode)}
                          onChange={handleChange}
                          disabled={!isEditing || isSaving || isLoading}
                        />
                      </div>
                    </div>
                    <div className="mt-3">
                      <span
                        className={`badge ${rules.christmasMode ? "bg-success" : "bg-secondary"}`}
                      >
                        {rules.christmasMode ? "Enabled" : "Disabled"}
                      </span>
                    </div>
                  </>,
                )}
              </div>

              <div className="d-flex flex-column flex-sm-row justify-content-end align-items-sm-center gap-3 mt-4">
                {message && (
                  <span className={`text-${messageType} small`} role="status">
                    <i
                      className={`bi ${
                        messageType === "success"
                          ? "bi-check-circle"
                          : "bi-exclamation-circle"
                      } me-1`}
                    ></i>
                    {message}
                  </span>
                )}

                <button
                  type="button"
                  className={`btn ${
                    isEditing
                      ? "business-rules-save-btn"
                      : "business-rules-edit-btn"
                  } px-4 py-2`}
                  onClick={handleButtonClick}
                  disabled={isSaving}
                >
                  <i
                    className={`bi ${
                      isSaving
                        ? "bi-arrow-repeat"
                        : isEditing
                          ? "bi-floppy"
                          : "bi-pencil-square"
                    } me-2`}
                  ></i>

                  {isSaving
                    ? "Saving..."
                    : isEditing
                      ? "Save Changes"
                      : "Modify Rules"}
                </button>
              </div>
            </form>

            <div className="alert alert-info mt-4 mb-0" role="note">
              <i className="bi bi-info-circle me-2"></i>
              Business rules are loaded from and saved to the database.
            </div>
          </>
        )}
      </main>
    </div>
  );
}
