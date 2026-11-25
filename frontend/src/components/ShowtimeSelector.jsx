import React, { useMemo, useState, useEffect } from "react";

import "./ShowtimeSelector.css";

export default function ShowtimeSelector({
  showtimes = [],
  loading,
  onSelectShowtime,
  selectedShowtimeId,
}) {
  const [selectedDate, setSelectedDate] = useState(null);

  // Format a date as YYYY-MM-DD using local calendar dates.
  function toDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  // Parse YYYY-MM-DD without timezone conversion.
  function parseDate(dateString) {
    if (!dateString) return null;

    const [year, month, day] = dateString.split("-").map(Number);

    if (!year || !month || !day) return null;

    return new Date(year, month - 1, day);
  }

  // Build the next 14 calendar days, starting today.
  const calendarDays = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return Array.from({ length: 14 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() + index);

      return {
        date,
        key: toDateKey(date),
        weekday: date.toLocaleDateString("en-US", {
          weekday: "short",
        }),
        day: date.getDate(),
        month: date.toLocaleDateString("en-US", {
          month: "short",
        }),
        isToday: index === 0,
      };
    });
  }, []);

  // Group showtimes by calendar date.
  const showtimesByDate = useMemo(() => {
    const grouped = {};

    showtimes.forEach((showtime) => {
      const dateKey = showtime.show_date?.slice(0, 10);

      if (!dateKey) return;

      if (!grouped[dateKey]) {
        grouped[dateKey] = [];
      }

      grouped[dateKey].push(showtime);
    });

    // Sort screenings by start time.
    Object.values(grouped).forEach((slots) => {
      slots.sort((a, b) =>
        (a.start_time || "").localeCompare(b.start_time || ""),
      );
    });

    return grouped;
  }, [showtimes]);

  // Automatically select the first available date.
  useEffect(() => {
    if (loading) return;

    const availableDate = calendarDays.find(
      (day) => showtimesByDate[day.key]?.length > 0,
    );

    if (availableDate) {
      setSelectedDate(availableDate.key);
    } else {
      setSelectedDate(null);
    }
  }, [loading, calendarDays, showtimesByDate]);

  // Showtimes for the currently selected date.
  const selectedDayShowtimes = selectedDate
    ? showtimesByDate[selectedDate] || []
    : [];

  const selectedDay = calendarDays.find((day) => day.key === selectedDate);

  function formatReadableDate(dateString) {
    const date = parseDate(dateString);

    if (!date) return dateString;

    return date.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  return (
    <div className="showtime-selector">
      <div className="showtime-selector__heading">
        <h3>Select Showtime & Tickets</h3>
        <span>Next 14 days</span>
      </div>

      {loading ? (
        <p className="text-muted">Loading showtimes...</p>
      ) : (
        <>
          {/* 14-day calendar bar */}
          <div className="showtime-calendar">
            <div className="showtime-calendar__scroll">
              {calendarDays.map((day) => {
                const hasShowtimes =
                  (showtimesByDate[day.key]?.length || 0) > 0;

                const isSelected = selectedDate === day.key;

                return (
                  <button
                    key={day.key}
                    type="button"
                    className={`showtime-calendar__day ${
                      isSelected ? "is-selected" : ""
                    } ${hasShowtimes ? "has-showtimes" : ""}`}
                    onClick={() => setSelectedDate(day.key)}
                    disabled={!hasShowtimes}
                    aria-pressed={isSelected}
                  >
                    <span className="showtime-calendar__weekday">
                      {day.isToday ? "Today" : day.weekday}
                    </span>

                    <span className="showtime-calendar__number">{day.day}</span>

                    <span className="showtime-calendar__month">
                      {day.month}
                    </span>

                    <span className="showtime-calendar__indicator">
                      {hasShowtimes ? "●" : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected day's showtimes */}
          <div className="showtime-results">
            {selectedDay ? (
              <div className="showtime-results__heading">
                <h4>{formatReadableDate(selectedDate)}</h4>
                <span>
                  {selectedDayShowtimes.length} screening
                  {selectedDayShowtimes.length !== 1 ? "s" : ""}
                </span>
              </div>
            ) : (
              <p className="text-muted">
                No upcoming showtimes are available in the next 14 days.
              </p>
            )}

            {selectedDate && selectedDayShowtimes.length === 0 && (
              <p className="text-muted">
                No screenings available on this day. Please select another date.
              </p>
            )}

            <div className="showtime-results__grid">
              {selectedDayShowtimes.map((slot) => {
                const isSelected = selectedShowtimeId === slot.id;

                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => onSelectShowtime(slot)}
                    className={`showtime-card ${
                      isSelected ? "is-selected" : ""
                    }`}
                  >
                    <span className="showtime-card__time">
                      {slot.start_time?.slice(0, 5)}
                    </span>

                    <span className="showtime-card__auditorium">
                      {slot.auditorium_name}
                    </span>

                    <span className="showtime-card__price">
                      €{Number(slot.price || 0).toFixed(2)}
                    </span>

                    {isSelected && (
                      <span className="showtime-card__selected">
                        ✓ Selected
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
