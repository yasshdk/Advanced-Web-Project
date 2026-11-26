const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

// Shared API request helper.
async function cashierRequest(endpoint, options = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      data.error || data.message || "Cashier request failed.",
    );

    error.status = response.status;
    throw error;
  }

  return data;
}

// Create a new cashier sale.
export async function createCashierBooking(bookingData) {
  return cashierRequest("/api/bookings", {
    method: "POST",
    body: JSON.stringify(bookingData),
  });
}

// Retrieve pending reservations.
export async function fetchPendingCashierReservations() {
  const data = await cashierRequest("/api/bookings/pending");

  return Array.isArray(data) ? data : data.reservations || [];
}

// Update seats on an existing reservation.
export async function updateCashierReservationSeats(
  reservationGroupId,
  reservationData,
) {
  if (!reservationGroupId) {
    throw new Error("A valid reservation group ID is required.");
  }

  return cashierRequest(
    `/api/bookings/${encodeURIComponent(reservationGroupId)}/seats`,
    {
      method: "PATCH",
      body: JSON.stringify(reservationData),
    },
  );
}

// Record cashier payment and confirm an existing reservation.
export async function payAndConfirmCashierReservation(
  reservationGroupId,
  paymentData,
) {
  if (!reservationGroupId) {
    throw new Error("A valid reservation group ID is required.");
  }

  return cashierRequest(
    `/api/bookings/${encodeURIComponent(reservationGroupId)}/cashier-payment`,
    {
      method: "POST",
      body: JSON.stringify(paymentData),
    },
  );
}

// TODO: Cancel an entire unpaid reservation group or selected seats.
export async function cancelCashierReservation(
  reservationGroupId,
  cancellationData,
) {
  if (!reservationGroupId) {
    throw new Error("A valid reservation group ID is required.");
  }

  return cashierRequest(
    `/api/bookings/${encodeURIComponent(reservationGroupId)}/cancel`,
    {
      method: "DELETE",
      body: JSON.stringify(cancellationData),
    },
  );
}
