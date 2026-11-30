import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchUserProfileBookings,
  cancelBookingGroup,
  cancelIndividualBooking,
  createReservationStripeCheckoutSession,
} from "../../../services/api";
import LoyaltyRewards from "./LoyaltyRewards";

export default function Profile() {
  const [bookings, setBookings] = useState([]);
  const [loyalty, setLoyalty] = useState({
    ticketCount: 0,
    rewardsAvailable: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // Confirmation modal state
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [paymentChecking, setPaymentChecking] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    loadUserBookings();
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentStatus = params.get("payment");
    const reservationGroupId = params.get("reservationGroupId");

    if (paymentStatus !== "success" || !reservationGroupId) return;

    let attempts = 0;
    let cancelled = false;
    let timer;

    setPaymentChecking(true);

    const checkPayment = async () => {
      if (cancelled) return;

      try {
        const data = await fetchUserProfileBookings();

        const latestBookings = Array.isArray(data) ? data : data.bookings || [];

        if (cancelled) return;

        setBookings(latestBookings);

        if (data.loyalty) {
          setLoyalty({
            ticketCount: Number(data.loyalty.ticketCount) || 0,
            rewardsAvailable: Number(data.loyalty.rewardsAvailable) || 0,
          });
        }

        const groupBookings = latestBookings.filter(
          (booking) =>
            String(booking.reservation_group_id) === String(reservationGroupId),
        );

        if (
          groupBookings.length > 0 &&
          groupBookings.every((booking) => booking.status === "confirmed")
        ) {
          setPaymentChecking(false);
          setSuccessMsg("Payment successful! Your reservations are confirmed.");
          window.history.replaceState({}, "", "/profile");
          return;
        }

        attempts++;

        if (attempts >= 15) {
          setPaymentChecking(false);
          setSuccessMsg(
            "Payment is still being processed. Please refresh your reservations shortly.",
          );
          window.history.replaceState({}, "", "/profile");
          return;
        }

        timer = setTimeout(checkPayment, 2000);
      } catch (err) {
        console.error("Payment status check failed:", err);
        setPaymentChecking(false);
      }
    };

    checkPayment();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  async function loadUserBookings() {
    try {
      setLoading(true);
      setError("");

      const data = await fetchUserProfileBookings();

      setBookings(Array.isArray(data) ? data : data.bookings || []);

      if (data.loyalty) {
        setLoyalty({
          ticketCount: Number(data.loyalty.ticketCount) || 0,
          rewardsAvailable: Number(data.loyalty.rewardsAvailable) || 0,
        });
      }
    } catch (err) {
      console.error("Failed to load profile bookings", err);
      setError("Failed to load your reservations. Please try again later.");
    } finally {
      setLoading(false);
    }
  }

  // Handle Pay Action for Existing Reservations
  const handlePay = async (group) => {
    try {
      setError("");

      if (!group.reservation_group_id) {
        setError("Reservation group ID is missing.");
        return;
      }

      const sessionData = await createReservationStripeCheckoutSession(
        group.reservation_group_id,
      );

      if (sessionData.url) {
        window.location.href = sessionData.url;
      } else {
        setError("Stripe Checkout URL was not returned.");
      }
    } catch (err) {
      console.error("Reservation payment error:", err);
      setError(err.message || "Failed to initialize payment.");
    }
  };

  // Open confirmation modal
  const requestConfirmation = (action) => {
    setError("");
    setSuccessMsg("");
    setPendingAction(action);
    setShowConfirmModal(true);
  };

  // Handle Remove/Cancel Action for Entire Reservation Group
  const handleRemoveGroup = (reservationGroupId) => {
    requestConfirmation({
      type: "group",
      reservationGroupId,
    });
  };

  // Handle removing a single seat from a reservation group
  const handleRemoveSeat = (bookingId, seatNum) => {
    requestConfirmation({
      type: "seat",
      bookingId,
      seatNum,
    });
  };

  // Execute confirmed cancellation
  const confirmAction = async () => {
    if (!pendingAction || actionLoading) return;

    try {
      setActionLoading(true);
      setError("");
      setSuccessMsg("");

      if (pendingAction.type === "group") {
        await cancelBookingGroup(pendingAction.reservationGroupId);

        setSuccessMsg("Reservation group successfully cancelled.");
      }

      if (pendingAction.type === "seat") {
        await cancelIndividualBooking(pendingAction.bookingId);

        setSuccessMsg(`Seat #${pendingAction.seatNum} successfully removed.`);
      }

      setShowConfirmModal(false);
      setPendingAction(null);

      await loadUserBookings();
    } catch (err) {
      setError(err.message || "The cancellation could not be completed.");
      setShowConfirmModal(false);
      setPendingAction(null);
    } finally {
      setActionLoading(false);
    }
  };

  // Close confirmation modal
  const closeConfirmModal = () => {
    if (actionLoading) return;

    setShowConfirmModal(false);
    setPendingAction(null);
  };

  if (loading) {
    return (
      <div className="text-center py-5 text-light">
        Loading your profile & reservations...
      </div>
    );
  }

  const now = new Date();

  // Safely combine the API date and showtime.
  const getShowDateTime = (group) => {
    if (!group.show_date) return null;

    const date = String(group.show_date).split("T")[0];
    const time = group.start_time || "00:00:00";

    const dateTime = new Date(`${date}T${time}`);

    return isNaN(dateTime.getTime()) ? null : dateTime;
  };

  // Group raw booking items by reservation_group_id
  const groupedMap = new Map();

  bookings.forEach((item) => {
    const groupId = item.reservation_group_id || `single-${item.id}`;

    if (!groupedMap.has(groupId)) {
      groupedMap.set(groupId, {
        reservation_group_id: item.reservation_group_id,
        movie_title: item.movie_title || item.movieTitle,
        show_date: item.show_date || item.showDate,
        start_time: item.start_time || item.startTime,
        auditorium_name: item.auditorium_name || item.auditoriumName,
        status: item.status,
        customer_email: item.customer_email,
        showtime_id: item.showtime_id || item.showtimeId,
        price: item.price || 12,
        seats: [],
      });
    }

    groupedMap.get(groupId).seats.push({
      id: item.id,
      seat_number: item.seat_number ?? item.seatNumber,
      status: item.status,
    });
  });

  const allGroups = Array.from(groupedMap.values());

  // Separate into Upcoming vs Passed.
  const upcomingBookings = allGroups.filter((group) => {
    const showDateTime = getShowDateTime(group);

    return showDateTime && showDateTime >= now;
  });

  const passedBookings = allGroups.filter((group) => {
    const showDateTime = getShowDateTime(group);

    return showDateTime && showDateTime < now;
  });

  const undatedBookings = allGroups.filter((group) => {
    return !getShowDateTime(group);
  });

  const sortedBookings = [
    ...upcomingBookings,
    ...undatedBookings,
    ...passedBookings,
  ];

  // Pagination logic
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;

  const currentBookings = sortedBookings.slice(
    indexOfFirstItem,
    indexOfLastItem,
  );

  const totalPages = Math.ceil(sortedBookings.length / itemsPerPage);

  return (
    <div className="container py-5 text-light">
      <div className="d-flex justify-content-between align-items-center mb-4 border-bottom border-secondary pb-3">
        <h2 className="text-warning m-0">👤 My Account & Reservations</h2>

        <button
          className="btn btn-outline-light btn-sm"
          onClick={() => navigate("/")}
        >
          ← Back to Movies
        </button>
      </div>

      {/* Loyalty Rewards */}
      <LoyaltyRewards
        loyaltyCount={loyalty.ticketCount}
        rewardsAvailable={loyalty.rewardsAvailable}
      />

      <div className="row mb-4">
        <div className="col-md-12">
          <div className="card bg-dark border-secondary p-4 shadow-sm">
            <h4 className="text-info mb-3">Reservation History</h4>

            <p className="text-muted small">
              View your upcoming showtimes and past cinema visits. For pay-later
              reservations, you can complete your payment, remove individual
              seats, or cancel the entire group below.
            </p>
          </div>
        </div>
      </div>

      {/* API notification area */}
      {(error || successMsg) && (
        <div
          className={`alert ${
            error ? "alert-danger" : "alert-success"
          } alert-dismissible fade show mb-4`}
          role="alert"
        >
          {error || successMsg}

          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={() => {
              setError("");
              setSuccessMsg("");
            }}
          />
        </div>
      )}

      {/* Payment verification message */}
      {paymentChecking && (
        <div className="alert alert-info mb-4">
          <span className="spinner-border spinner-border-sm me-2" />
          Verifying your payment. Please wait while we confirm your
          reservations...
        </div>
      )}

      {sortedBookings.length === 0 ? (
        <div className="text-center py-5 text-muted bg-dark rounded border border-secondary">
          <p className="lead mb-0">You have no reservations found.</p>
        </div>
      ) : (
        <>
          <div className="table-responsive">
            <table className="table table-dark table-hover align-middle border-secondary">
              <thead>
                <tr className="text-warning">
                  <th>Movie</th>
                  <th>Date & Time</th>
                  <th>Auditorium</th>
                  <th>Seats</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>

              <tbody>
                {currentBookings.map((group, idx) => {
                  const showDateTime = getShowDateTime(group);
                  const isUpcoming = showDateTime && showDateTime >= now;
                  const isReserved = group.status === "reserved";

                  return (
                    <tr key={group.reservation_group_id || idx}>
                      <td className="fw-bold">
                        {group.movie_title || "Cinema Screening"}
                      </td>

                      <td>
                        {group.show_date
                          ? String(group.show_date).split("T")[0]
                          : "Date unavailable"}

                        {group.start_time && (
                          <> at {group.start_time.slice(0, 5)}</>
                        )}

                        <div>
                          <span
                            className={`badge ${
                              isUpcoming ? "bg-success" : "bg-secondary"
                            } mt-1`}
                          >
                            {isUpcoming
                              ? "Upcoming"
                              : showDateTime
                                ? "Passed"
                                : "Date unavailable"}
                          </span>
                        </div>
                      </td>

                      <td>{group.auditorium_name || "Main Auditorium"}</td>

                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          {group.seats.map((seat) => (
                            <span
                              key={seat.id}
                              className="badge bg-info text-dark fw-bold px-2 py-1 d-flex align-items-center gap-1"
                            >
                              Seat {seat.seat_number}
                              {isUpcoming &&
                                isReserved &&
                                group.seats.length > 1 && (
                                  <button
                                    type="button"
                                    className="btn-close btn-close-white"
                                    style={{
                                      fontSize: "0.5rem",
                                    }}
                                    aria-label="Remove seat"
                                    onClick={() =>
                                      handleRemoveSeat(
                                        seat.id,
                                        seat.seat_number,
                                      )
                                    }
                                    title={`Remove seat ${seat.seat_number}`}
                                  />
                                )}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td>
                        <span
                          className={`badge ${
                            group.status === "confirmed"
                              ? "bg-danger"
                              : "bg-warning text-dark"
                          }`}
                        >
                          {group.status === "confirmed"
                            ? "Paid / Confirmed"
                            : "Pay-Later Reserved"}
                        </span>
                      </td>

                      <td className="text-end">
                        {isUpcoming && isReserved ? (
                          <div
                            className="btn-group btn-group-sm gap-2"
                            role="group"
                          >
                            <button
                              className="btn btn-warning fw-bold"
                              onClick={() => handlePay(group)}
                            >
                              💳 Pay Now
                            </button>

                            <button
                              className="btn btn-outline-danger"
                              onClick={() =>
                                handleRemoveGroup(group.reservation_group_id)
                              }
                              disabled={!group.reservation_group_id}
                            >
                              🗑️ Remove Group
                            </button>
                          </div>
                        ) : (
                          <span className="text-muted small fst-italic">
                            No action needed
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Bootstrap Pagination */}
          {totalPages > 1 && (
            <nav className="d-flex justify-content-center mt-4">
              <ul className="pagination">
                <li
                  className={`page-item ${currentPage === 1 ? "disabled" : ""}`}
                >
                  <button
                    className="page-link bg-dark text-warning border-secondary"
                    onClick={() =>
                      setCurrentPage((page) => Math.max(page - 1, 1))
                    }
                  >
                    Previous
                  </button>
                </li>

                {Array.from({ length: totalPages }).map((_, index) => (
                  <li
                    key={index + 1}
                    className={`page-item ${
                      currentPage === index + 1 ? "active" : ""
                    }`}
                  >
                    <button
                      className={`page-link ${
                        currentPage === index + 1
                          ? "bg-warning text-dark border-warning"
                          : "bg-dark text-light border-secondary"
                      }`}
                      onClick={() => setCurrentPage(index + 1)}
                    >
                      {index + 1}
                    </button>
                  </li>
                ))}

                <li
                  className={`page-item ${
                    currentPage === totalPages ? "disabled" : ""
                  }`}
                >
                  <button
                    className="page-link bg-dark text-warning border-secondary"
                    onClick={() =>
                      setCurrentPage((page) => Math.min(page + 1, totalPages))
                    }
                  >
                    Next
                  </button>
                </li>
              </ul>
            </nav>
          )}
        </>
      )}

      {/* Bootstrap-style Confirmation Modal */}
      {showConfirmModal && (
        <div
          className="modal d-block"
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
          style={{ backgroundColor: "rgba(0,0,0,0.7)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content bg-dark text-light border-secondary">
              <div className="modal-header border-secondary">
                <h5 className="modal-title text-warning">
                  Confirm Cancellation
                </h5>

                <button
                  type="button"
                  className="btn-close btn-close-white"
                  aria-label="Close"
                  onClick={closeConfirmModal}
                  disabled={actionLoading}
                />
              </div>

              <div className="modal-body">
                {pendingAction?.type === "group" ? (
                  <p>
                    Are you sure you want to cancel the entire reservation
                    group? All reserved seats in this group will be removed.
                  </p>
                ) : (
                  <p>
                    Are you sure you want to remove seat #
                    <strong>{pendingAction?.seatNum}</strong> from this
                    reservation?
                  </p>
                )}
              </div>

              <div className="modal-footer border-secondary">
                <button
                  type="button"
                  className="btn btn-outline-light"
                  onClick={closeConfirmModal}
                  disabled={actionLoading}
                >
                  Keep Reservation
                </button>

                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={confirmAction}
                  disabled={actionLoading}
                >
                  {actionLoading ? "Cancelling..." : "Yes, Cancel"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
