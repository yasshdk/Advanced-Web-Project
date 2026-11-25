import React from "react";

// Timeline dimensions.
const PIXELS_PER_HOUR = 60;
const PIXELS_PER_MINUTE = PIXELS_PER_HOUR / 60;
const AUDITORIUM_COLUMN_WIDTH = 180;
const HOURS_PER_DAY = 24;
const DAY_WIDTH = PIXELS_PER_HOUR * HOURS_PER_DAY;

// Convert HH:MM into minutes after midnight.
function timeToMinutes(time) {
  if (!time) return 0;

  const [hours, minutes] = String(time).slice(0, 5).split(":").map(Number);

  return (hours || 0) * 60 + (minutes || 0);
}

// Format a date for display.
function formatDate(dateString) {
  const date = new Date(`${dateString}T12:00:00`);

  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Get the auditorium's display name.
function getAuditoriumName(auditorium, index) {
  if (typeof auditorium === "string") return auditorium;

  return (
    auditorium.name ||
    auditorium.auditorium_name ||
    `Auditorium ${auditorium.id ?? index + 1}`
  );
}

// Get a stable identifier for an auditorium.
function getAuditoriumKey(auditorium, index) {
  if (typeof auditorium === "string") return auditorium;

  return auditorium.id ?? auditorium.name ?? index;
}

// Check whether an event belongs to an auditorium.
function eventBelongsToAuditorium(event, auditorium) {
  const eventName = event.auditorium;
  const eventId = event.auditoriumId;

  if (typeof auditorium === "string") {
    return String(eventName) === auditorium || String(eventId) === auditorium;
  }

  return (
    String(eventName) === String(auditorium.name) ||
    String(eventName) === String(auditorium.auditorium_name) ||
    String(eventName) === String(auditorium.id) ||
    String(eventId) === String(auditorium.id)
  );
}

// One day of the timetable.
// This is used for both the main 14-day timeline and the daily sections.
function TimelineGrid({ dates, events, auditoriums, compact = false }) {
  const safeDates = Array.isArray(dates) ? dates : [];
  const safeEvents = Array.isArray(events) ? events : [];
  const safeAuditoriums = Array.isArray(auditoriums) ? auditoriums : [];

  if (safeDates.length === 0) {
    return <p>No scheduled dates available.</p>;
  }

  const totalTimelineWidth = safeDates.length * DAY_WIDTH;
  const totalWidth = AUDITORIUM_COLUMN_WIDTH + totalTimelineWidth;

  // Create labels for all 24 hours.
  const hours = Array.from({ length: HOURS_PER_DAY }, (_, index) => index);

  return (
    <div
      className="ms-timeline-content"
      style={{
        width: totalWidth,
        minWidth: totalWidth,
      }}
    >
      {/* Date and hour headings */}
      <div
        style={{
          display: "flex",
          width: totalWidth,
          minWidth: totalWidth,
          background: "#252832",
          color: "#fff",
          position: "sticky",
          top: 0,
          zIndex: 3,
        }}
      >
        <div
          style={{
            width: AUDITORIUM_COLUMN_WIDTH,
            minWidth: AUDITORIUM_COLUMN_WIDTH,
            padding: 10,
            display: "flex",
            alignItems: "center",
            fontWeight: "bold",
            borderRight: "1px solid #444854",
          }}
        >
          Auditorium
        </div>

        <div style={{ display: "flex" }}>
          {safeDates.map((date) => (
            <div
              key={date}
              style={{
                width: DAY_WIDTH,
                minWidth: DAY_WIDTH,
                borderRight: "2px solid #ffc700",
              }}
            >
              {/* Date heading */}
              <div
                style={{
                  height: 35,
                  padding: 7,
                  textAlign: "center",
                  fontWeight: "bold",
                  color: "#ffc700",
                  borderBottom: "1px solid #444854",
                }}
              >
                {formatDate(date)}
              </div>

              {/* Hour headings */}
              <div style={{ display: "flex", height: 35 }}>
                {hours.map((hour) => (
                  <div
                    key={`${date}-${hour}`}
                    style={{
                      width: PIXELS_PER_HOUR,
                      minWidth: PIXELS_PER_HOUR,
                      padding: 5,
                      boxSizing: "border-box",
                      fontSize: 11,
                      borderLeft: "1px solid #41444e",
                    }}
                  >
                    {String(hour).padStart(2, "0")}:00
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Auditorium rows */}
      {safeAuditoriums.length === 0 ? (
        <p style={{ padding: 15 }}>No auditoriums available.</p>
      ) : (
        safeAuditoriums.map((auditorium, auditoriumIndex) => {
          const auditoriumName = getAuditoriumName(auditorium, auditoriumIndex);

          const auditoriumKey = getAuditoriumKey(auditorium, auditoriumIndex);

          return (
            <div
              key={auditoriumKey}
              style={{
                display: "flex",
                width: totalWidth,
                minWidth: totalWidth,
                minHeight: compact ? 60 : 70,
                borderBottom: "1px solid #343741",
              }}
            >
              {/* Fixed-width auditorium name */}
              <div
                style={{
                  width: AUDITORIUM_COLUMN_WIDTH,
                  minWidth: AUDITORIUM_COLUMN_WIDTH,
                  padding: 10,
                  boxSizing: "border-box",
                  display: "flex",
                  alignItems: "center",
                  background: "#20232b",
                  color: "#fff",
                  fontWeight: "bold",
                  borderRight: "1px solid #444854",
                  position: "sticky",
                  left: 0,
                  zIndex: 2,
                }}
              >
                {auditoriumName}
              </div>

              {/* All days for this auditorium */}
              <div style={{ display: "flex" }}>
                {safeDates.map((date) => {
                  const dayEvents = safeEvents.filter((event) => {
                    return (
                      event.date === date &&
                      eventBelongsToAuditorium(event, auditorium)
                    );
                  });

                  return (
                    <div
                      key={`${auditoriumKey}-${date}`}
                      style={{
                        width: DAY_WIDTH,
                        minWidth: DAY_WIDTH,
                        height: compact ? 60 : 70,
                        position: "relative",
                        borderRight: "2px solid #ffc700",
                        backgroundImage: `repeating-linear-gradient(
                          to right,
                          transparent 0,
                          transparent ${PIXELS_PER_HOUR - 1}px,
                          #343741 ${PIXELS_PER_HOUR - 1}px,
                          #343741 ${PIXELS_PER_HOUR}px
                        )`,
                      }}
                    >
                      {dayEvents.map((event, eventIndex) => {
                        const start = timeToMinutes(event.startTime);
                        const end = timeToMinutes(event.endTime);

                        if (end <= 0 || start >= 1440) {
                          return null;
                        }

                        const visibleStart = Math.max(0, start);
                        const visibleEnd = Math.min(1440, end);

                        const left = visibleStart * PIXELS_PER_MINUTE;

                        const width = Math.max(
                          30,
                          (visibleEnd - visibleStart) * PIXELS_PER_MINUTE,
                        );

                        const isPrivate = event.type === "private";

                        return (
                          <div
                            key={
                              event.id ??
                              `${date}-${auditoriumKey}-${eventIndex}`
                            }
                            title={`${event.title} (${event.startTime} - ${event.endTime})`}
                            style={{
                              position: "absolute",
                              left,
                              top: 8,
                              width,
                              height: compact ? 44 : 52,
                              boxSizing: "border-box",
                              overflow: "hidden",
                              padding: 5,
                              borderRadius: 5,
                              background: isPrivate ? "#b83232" : "#176b87",
                              color: "#fff",
                              fontSize: 11,
                              border: "1px solid rgba(255,255,255,0.25)",
                              zIndex: 1,
                            }}
                          >
                            <strong>{event.title}</strong>
                            <div>
                              {event.startTime} - {event.endTime}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export default function MasterTimeline({
  dates = [],
  events = [],
  auditoriums = [],
  selectedDate = "",
  showAllDates = false,
}) {
  const safeDates = Array.isArray(dates) ? dates : [];
  const safeEvents = Array.isArray(events) ? events : [];
  const safeAuditoriums = Array.isArray(auditoriums) ? auditoriums : [];

  // The main timetable always displays the complete 14-day range.
  // The second timetable only displays dates that have events.
  const scheduledDates = safeDates.filter((date) =>
    safeEvents.some((event) => event.date === date),
  );

  return (
    <div>
      {/* MAIN 14-DAY TIMETABLE */}
      <div className="ms-panel" style={{ marginBottom: 24 }}>
        <h4 style={{ marginBottom: 15 }}>Two-Week Master Timetable</h4>

        <div
          className="ms-timeline-scroll"
          style={{
            width: "100%",
            maxWidth: "100%",
            overflowX: "auto",
            overflowY: "hidden",
            WebkitOverflowScrolling: "touch",
            border: "1px solid #343741",
            borderRadius: 6,
          }}
        >
          <TimelineGrid
            dates={safeDates}
            events={safeEvents}
            auditoriums={safeAuditoriums}
          />
        </div>
      </div>

      {/* ADDITIONAL DAILY TIMETABLES */}
      {showAllDates && (
        <div className="ms-panel" style={{ marginBottom: 24 }}>
          <h4 style={{ marginBottom: 8 }}>
            All Scheduled Dates – Daily Timetables
          </h4>

          <p className="ms-muted" style={{ marginBottom: 18 }}>
            Each date below displays its complete 24-hour schedule.
          </p>

          {scheduledDates.length === 0 ? (
            <p>No scheduled events found in this 14-day period.</p>
          ) : (
            scheduledDates.map((date) => {
              const dayEvents = safeEvents.filter(
                (event) => event.date === date,
              );

              return (
                <div key={date} style={{ marginBottom: 25 }}>
                  <h5 style={{ color: "#ffc700", marginBottom: 10 }}>
                    {formatDate(date)}
                  </h5>

                  <div
                    className="ms-timeline-scroll"
                    style={{
                      width: "100%",
                      maxWidth: "100%",
                      overflowX: "auto",
                      overflowY: "hidden",
                      WebkitOverflowScrolling: "touch",
                      border: "1px solid #343741",
                      borderRadius: 6,
                    }}
                  >
                    <TimelineGrid
                      dates={[date]}
                      events={dayEvents}
                      auditoriums={safeAuditoriums}
                      compact
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* COLOUR LEGEND */}
      <div
        className="ms-panel"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 25,
          marginTop: 20,
        }}
      >
        <strong>Schedule Legend:</strong>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              width: 18,
              height: 18,
              background: "#176b87",
              borderRadius: 4,
              display: "inline-block",
            }}
          />
          <span>Blue – Normal public movie schedule</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              width: 18,
              height: 18,
              background: "#b83232",
              borderRadius: 4,
              display: "inline-block",
            }}
          />
          <span>Red – Private screening</span>
        </div>
      </div>
    </div>
  );
}
