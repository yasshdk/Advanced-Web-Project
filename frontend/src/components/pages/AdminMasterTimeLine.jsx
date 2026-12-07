/**
 * FILE: AdminMasterTimeLine.jsx
 *
 * PURPOSE:
 * This is the main page for the cinema administration master timetable.
 *
 * It:
 * 1. Loads public showtimes from the backend.
 * 2. Loads private screenings from the backend.
 * 3. Loads auditorium information.
 * 4. Combines all bookings into one event list.
 * 5. Generates a continuous 14-day date range.
 * 6. Passes all 14 dates and events to MasterTimeline.jsx.
 * 7. Controls the additional daily timetable checkbox.
 */

// Import React and the hooks used for state, loading and calculations.
import React, { useEffect, useMemo, useState } from "react";

// Import the existing admin navigation component.
import AdminNavigation from "./AdminNavigation";

// Import the timetable component from our separate folder.
import MasterTimeline from "./AdminMasterLine/MasterTimeline";

// Import the existing API functions used to retrieve schedule data.
import {
  fetchAdminMasterSchedule,
  fetchSchedulingAuditoriums,
} from "../../../services/api";

// --------------------------------------------------
// DATE AND TIME HELPER FUNCTIONS
// --------------------------------------------------

// Return today's date in YYYY-MM-DD format using local time.
function getTodayDate() {
  const today = new Date();

  // Get the current year.
  const year = today.getFullYear();

  // Get the current month and add a leading zero if needed.
  const month = String(today.getMonth() + 1).padStart(2, "0");

  // Get today's day and add a leading zero if needed.
  const day = String(today.getDate()).padStart(2, "0");

  // Return the formatted date.
  return `${year}-${month}-${day}`;
}

// Convert an API date into YYYY-MM-DD format.
function getDatePart(value) {
  // Return an empty string if no date was supplied.
  if (!value) return "";

  // If the API already returns a string, take its date portion.
  if (typeof value === "string") {
    return value.slice(0, 10);
  }

  // Convert non-string date values into JavaScript dates.
  const date = new Date(value);

  // Check whether the date is valid.
  if (Number.isNaN(date.getTime())) return "";

  // Extract the year.
  const year = date.getFullYear();

  // Extract and format the month.
  const month = String(date.getMonth() + 1).padStart(2, "0");

  // Extract and format the day.
  const day = String(date.getDate()).padStart(2, "0");

  // Return the formatted date.
  return `${year}-${month}-${day}`;
}

// Convert a time value into HH:MM format.
function getTimePart(value) {
  // Use midnight if the API did not provide a time.
  if (!value) return "00:00";

  // Remove seconds if the API returns HH:MM:SS.
  return String(value).slice(0, 5);
}

function getEndTimePart(value) {
  if (!value) return "";

  const timeMatch = String(value).match(/[T ](\d{2}:\d{2})/);

  if (timeMatch) {
    return timeMatch[1];
  }

  return getTimePart(value);
}
// Convert HH:MM into the number of minutes after midnight.
function timeToMinutes(value) {
  // Format the supplied time first.
  const formattedTime = getTimePart(value);

  // Separate hours and minutes.
  const [hours, minutes] = formattedTime.split(":").map(Number);

  // Convert the time into minutes.
  return (hours || 0) * 60 + (minutes || 0);
}

// Calculate the ending time of a screening.
function calculateEndTime(startTime, duration) {
  // Convert the starting time into minutes.
  const startMinutes = timeToMinutes(startTime);

  // Add the movie runtime to the starting time.
  const totalMinutes = startMinutes + Number(duration || 120);

  // Keep the result within the same calendar day.
  // The current timeline component displays bookings within one day.
  const safeMinutes = Math.min(totalMinutes, 1439);

  // Calculate the ending hour.
  const hours = Math.floor(safeMinutes / 60);

  // Calculate the remaining minutes.
  const minutes = safeMinutes % 60;

  // Return the ending time as HH:MM.
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

// --------------------------------------------------
// 14-DAY DATE RANGE FUNCTION
// --------------------------------------------------

// Generate exactly 14 consecutive dates from a starting date.
function generateFourteenDays(startingDate) {
  // Create an empty array to hold the dates.
  const dates = [];

  // Create a JavaScript date using midday to avoid timezone
  // changes around midnight affecting the calendar date.
  const currentDate = new Date(`${startingDate}T12:00:00`);

  // Generate 14 dates, including the starting date.
  for (let index = 0; index < 14; index += 1) {
    // Get the year of the current date.
    const year = currentDate.getFullYear();

    // Get the month and format it with a leading zero.
    const month = String(currentDate.getMonth() + 1).padStart(2, "0");

    // Get the day and format it with a leading zero.
    const day = String(currentDate.getDate()).padStart(2, "0");

    // Add this date to the array.
    dates.push(`${year}-${month}-${day}`);

    // Move forward exactly one calendar day.
    currentDate.setDate(currentDate.getDate() + 1);
  }

  // Return the complete 14-day array.
  return dates;
}

// --------------------------------------------------
// MAIN ADMIN MASTER SCHEDULE COMPONENT
// --------------------------------------------------

export default function AdminMasterScheduler({ embedded = false }) {
  // ------------------------------------------------
  // STATE VARIABLES
  // ------------------------------------------------

  // Store all public movie showtimes received from the backend.
  const [publicShowtimes, setPublicShowtimes] = useState([]);

  // Store all private screenings received from the backend.
  const [privateScreenings, setPrivateScreenings] = useState([]);

  // Store the cinema auditorium records.
  const [systemAuditoriums, setSystemAuditoriums] = useState([]);

  // Store the backend's date range information, if provided.
  const [dateRange, setDateRange] = useState(null);

  // Track whether the backend information is still loading.
  const [loading, setLoading] = useState(true);

  // Store any error returned while loading the schedule.
  const [error, setError] = useState("");

  // The selected date is the first day of the 14-day timetable.
  const [selectedDate, setSelectedDate] = useState(getTodayDate());

  // Control whether the additional daily timetables are displayed.
  const [showAllDates, setShowAllDates] = useState(false);

  // ------------------------------------------------
  // LOAD DATA FROM THE BACKEND
  // ------------------------------------------------

  // Run this effect once when the page is opened.
  useEffect(() => {
    // Create an asynchronous function to load the information.
    async function loadMasterData() {
      try {
        // Show the loading message.
        setLoading(true);

        // Clear any previous error.
        setError("");

        // Request the schedule and auditorium data.
        // Both requests run at the same time.
        const [scheduleData, auditoriumData] = await Promise.all([
          fetchAdminMasterSchedule(),
          fetchSchedulingAuditoriums(),
        ]);

        // Save the backend date range.
        setDateRange(scheduleData.dateRange || null);

        // Save public showtimes.
        setPublicShowtimes(scheduleData.publicShowtimes || []);

        // Save private screenings.
        setPrivateScreenings(scheduleData.privateScreenings || []);

        // Extract the auditorium array from the API response.
        const auditoriumList =
          auditoriumData.auditoriums || auditoriumData || [];

        // Save the auditorium list only if it is an array.
        setSystemAuditoriums(
          Array.isArray(auditoriumList) ? auditoriumList : [],
        );

        // If the backend provides a first date, use it
        // as the beginning of the 14-day timetable.
        if (scheduleData.dateRange?.firstDate) {
          const firstDate = getDatePart(scheduleData.dateRange.firstDate);

          // Update the selected date if it is valid.
          if (firstDate) {
            setSelectedDate(firstDate);
          }
        }
      } catch (err) {
        // Print the original error in the browser console.
        console.error("Could not load master schedule:", err);

        // Display a readable error on the page.
        setError(err.message || "Could not load the master schedule.");
      } finally {
        // Hide the loading message when the requests finish.
        setLoading(false);
      }
    }

    // Start loading the schedule.
    loadMasterData();
  }, []);

  // ------------------------------------------------
  // COMBINE PUBLIC AND PRIVATE BOOKINGS
  // ------------------------------------------------

  // useMemo recalculates the event list only when
  // public showtimes or private screenings change.
  const allEvents = useMemo(() => {
    // Convert public showtimes into the common event format.
    const publicEvents = publicShowtimes.map((item) => {
      // Extract the movie starting time.
      const startTime = getTimePart(item.start_time);

      // Get the movie runtime, using 120 minutes if missing.
      const duration = Number(item.runtime_minutes || 120);

      // Return the converted public event.
      return {
        // Give the event a unique public identifier.
        id: `public-${item.id}`,

        // Identify the event using its database screening type.
        type: item.screening_type === "private" ? "private" : "public",

        // Store the movie title.
        title: item.movie_title || "Untitled movie",

        // Store the date of the public showtime.
        date: getDatePart(item.show_date),

        // Store the starting time.
        startTime,

        // Use the actual end time calculated and stored by the database.
        endTime: getEndTimePart(item.ends_at),

        // Store the auditorium name, if supplied.
        auditorium: item.auditorium_name || item.auditorium || "",

        // Store the auditorium ID for matching.
        auditoriumId: item.auditorium_id,

        // Keep the ticket price available.
        price: item.price,
      };
    });

    // Convert private screenings into the same event format.
    const privateEvents = privateScreenings.map((item) => {
      // Extract the requested starting time.
      const startTime = getTimePart(item.preferred_start_time);

      // Use 120 minutes as the default private screening duration.
      const duration = 120;

      // Return the converted private event.
      return {
        // Give the event a unique private identifier.
        id: `private-${item.id}`,

        // Identify this event as a private screening.
        type: "private",

        // Use the requested movie title or a fallback title.
        title:
          item.requested_movie_title ||
          `Private screening - ${item.company_name || "Private booking"}`,

        // Store the requested screening date.
        date: getDatePart(item.preferred_date),

        // Store the starting time.
        startTime,

        // Use the actual end time calculated and stored by the database.
        endTime: getEndTimePart(item.ends_at),

        // Store the auditorium name, if supplied.
        auditorium: item.auditorium_name || item.auditorium || "",

        // Store the auditorium ID for matching.
        auditoriumId: item.auditorium_id,

        // Keep the guest count available.
        guests: item.guest_count,
      };
    });

    // Combine public and private events into one array.
    const combinedEvents = [...publicEvents, ...privateEvents];

    // Remove events without a valid date or starting time.
    return combinedEvents.filter((event) => event.date && event.startTime);
  }, [publicShowtimes, privateScreenings]);

  // ------------------------------------------------
  // CREATE THE MAIN 14-DAY TIMETABLE
  // ------------------------------------------------

  const dates = useMemo(() => {
    const startingDate = getDatePart(selectedDate) || getTodayDate();

    // Checkbox unchecked: show 14 days.
    if (!showAllDates) {
      return generateFourteenDays(startingDate);
    }

    // Checkbox checked: show all dates through the last booking.
    const eventDates = allEvents
      .map((event) => event.date)
      .filter((date) => date >= startingDate)
      .sort();

    const lastDate = eventDates[eventDates.length - 1];

    if (!lastDate) return generateFourteenDays(startingDate);

    const allDates = [];
    const currentDate = new Date(`${startingDate}T12:00:00`);
    const endDate = new Date(`${lastDate}T12:00:00`);

    while (currentDate <= endDate) {
      const year = currentDate.getFullYear();
      const month = String(currentDate.getMonth() + 1).padStart(2, "0");
      const day = String(currentDate.getDate()).padStart(2, "0");

      allDates.push(`${year}-${month}-${day}`);
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return allDates;
  }, [selectedDate, showAllDates, allEvents]);

  // ------------------------------------------------
  // FILTER EVENTS TO THE 14-DAY PERIOD
  // ------------------------------------------------

  // Keep only bookings whose dates are within the 14-day range.
  const visibleEvents = useMemo(() => {
    // Filter the combined event list.
    return allEvents.filter((event) => {
      // Check whether the event date exists in the 14-day array.
      return dates.includes(event.date);
    });
  }, [allEvents, dates]);

  // ------------------------------------------------
  // PREPARE THE AUDITORIUM LIST
  // ------------------------------------------------

  // Convert the auditorium data into a consistent format
  // that MasterTimeline.jsx can understand.
  const auditoriums = useMemo(() => {
    // If the API returned real auditorium records, use them.
    if (systemAuditoriums.length > 0) {
      // Keep the first four real auditoriums.
      return systemAuditoriums.slice(0, 4).map((item) => {
        // If the API returned a string, convert it into an object.
        if (typeof item === "string") {
          return {
            id: item,
            name: item,
          };
        }

        // Otherwise preserve the real auditorium details.
        return {
          ...item,

          // Standardise the auditorium ID.
          id: item.id ?? item.auditorium_id,

          // Standardise the auditorium name.
          name: item.name || item.auditorium_name || `Auditorium ${item.id}`,
        };
      });
    }

    // If no auditorium records exist, build a list
    // using the auditorium information on the events.
    const uniqueAuditoriums = new Map();

    // Examine every event in the 14-day period.
    visibleEvents.forEach((event) => {
      // Use the auditorium ID when available.
      const key = event.auditoriumId ?? event.auditorium;

      // Ignore events without auditorium information.
      if (key !== undefined && key !== null && key !== "") {
        // Add the auditorium if it has not already been added.
        uniqueAuditoriums.set(String(key), {
          id: event.auditoriumId ?? String(key),
          name: event.auditorium || `Auditorium ${key}`,
        });
      }
    });

    // Return the auditorium list.
    return Array.from(uniqueAuditoriums.values()).slice(0, 4);
  }, [systemAuditoriums, visibleEvents]);

  // ------------------------------------------------
  // CALCULATE TWO-WEEK STATISTICS
  // ------------------------------------------------

  // Count public showtimes in the displayed 14-day period.
  const publicCount = visibleEvents.filter(
    (event) => event.type === "public",
  ).length;

  // Count private screenings in the displayed 14-day period.
  const privateCount = visibleEvents.filter(
    (event) => event.type === "private",
  ).length;

  // Count all events in the displayed 14-day period.
  const totalCount = visibleEvents.length;

  // ------------------------------------------------
  // PAGE DISPLAY
  // ------------------------------------------------

  const PageContent = embedded ? "div" : "main";

  return (
    <div className={embedded ? "master-schedule-embedded" : "admin-page"}>
      {!embedded && <AdminNavigation />}

      <PageContent
        className={`admin-master-schedule ${
          embedded ? "embedded-master-schedule" : "admin-page-content"
        }`}
      >
        {/* Page-specific styling. */}
        <style>{`

        /* Prevent the page from expanding beyond its container. */
        .admin-master-schedule {
          color: #f1f1f1;
          padding: 24px;
          width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }

        /* General panel styling. */
        .ms-panel {
          background: #17191f;
          border: 1px solid #343741;
          border-radius: 10px;
          padding: 18px;
          min-width: 0;
        }

        /* Secondary text colour. */
        .ms-muted {
          color: #a4a8b3;
        }

        /* Enable horizontal scrolling on the timetable. */
        .ms-timeline-scroll {
          width: 100%;
          max-width: 100%;
          overflow-x: auto;
          overflow-y: hidden;
          -webkit-overflow-scrolling: touch;
        }

        /* Error message styling. */
        .ms-error {
          background: #512929;
          border: 1px solid #a34a4a;
          padding: 14px;
          border-radius: 8px;
          margin-bottom: 15px;
        }

        /* Statistics card styling. */
        .ms-stat-card {
          background: #20232b;
          border: 1px solid #343741;
          border-radius: 8px;
          padding: 16px;
        }

        /* Large statistics numbers. */
        .ms-stat-number {
          font-size: 26px;
          font-weight: bold;
        }

        /* Date and checkbox controls layout. */
        .ms-controls {
          display: flex;
          flex-wrap: wrap;
          gap: 18px;
          align-items: center;
          margin-bottom: 20px;
        }

        /* Date picker styling. */
        .ms-controls input[type="date"] {
          background: #20232b;
          color: white;
          border: 1px solid #454956;
          padding: 8px;
          border-radius: 5px;
        }

        /* Keep the checkbox and its label aligned. */
        .ms-controls label {
          display: flex;
          align-items: center;
          gap: 8px;
        }

      `}</style>

        {/* -------------------------------------------- */}
        {/* PAGE HEADING */}
        {/* -------------------------------------------- */}

        <div style={{ marginBottom: 24 }}>
          {/* Main page title. */}
          <h2>Master Schedule</h2>

          {/* Brief description of the timetable. */}
          <p className="ms-muted">
            Two-week overview of public showtimes and private screenings.
          </p>
        </div>

        {/* -------------------------------------------- */}
        {/* LOADING MESSAGE */}
        {/* -------------------------------------------- */}

        {/* Display this while the API requests are running. */}
        {loading && <div className="ms-panel">Loading master schedule...</div>}

        {/* -------------------------------------------- */}
        {/* ERROR MESSAGE */}
        {/* -------------------------------------------- */}

        {/* Display this if the backend requests fail. */}
        {error && <div className="ms-error">{error}</div>}

        {/* -------------------------------------------- */}
        {/* MAIN SCHEDULE CONTENT */}
        {/* -------------------------------------------- */}

        {/* Show the schedule only after loading has finished successfully. */}
        {!loading && !error && (
          <>
            {/* ------------------------------------------ */}
            {/* STATISTICS */}
            {/* ------------------------------------------ */}

            <div className="row g-3 mb-4">
              {/* Public showtimes statistic. */}
              <div className="col-md-4">
                <div className="ms-stat-card">
                  <div className="ms-muted">Public showtimes</div>

                  <div className="ms-stat-number" style={{ color: "#ffc700" }}>
                    {publicCount}
                  </div>
                </div>
              </div>

              {/* Private screenings statistic. */}
              <div className="col-md-4">
                <div className="ms-stat-card">
                  <div className="ms-muted">Private screenings</div>

                  <div className="ms-stat-number" style={{ color: "#ff7777" }}>
                    {privateCount}
                  </div>
                </div>
              </div>

              {/* Total events statistic. */}
              <div className="col-md-4">
                <div className="ms-stat-card">
                  <div className="ms-muted">Total scheduled events</div>

                  <div className="ms-stat-number">{totalCount}</div>
                </div>
              </div>
            </div>

            {/* ------------------------------------------ */}
            {/* DATE AND DISPLAY CONTROLS */}
            {/* ------------------------------------------ */}

            <div className="ms-controls">
              {/* Allow the administrator to choose the first day. */}
              <label>
                Select starting date:
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(event) => {
                    setSelectedDate(event.target.value);
                  }}
                />
              </label>

              {/* Toggle the additional daily timetable section. */}
              <label>
                <input
                  type="checkbox"
                  checked={showAllDates}
                  onChange={(event) => {
                    setShowAllDates(event.target.checked);
                  }}
                />
                View all scheduled dates
              </label>
            </div>

            {/* ------------------------------------------ */}
            {/* 14-DAY TIMELINE */}
            {/* ------------------------------------------ */}

            {/* Show the number of dates being passed to the timeline. */}
            <p className="ms-muted">
              Showing {dates.length} days: {dates[0]} to{" "}
              {dates[dates.length - 1]}
            </p>

            {/* Pass the COMPLETE 14-day array to MasterTimeline. */}
            <MasterTimeline
              dates={dates}
              events={visibleEvents}
              auditoriums={auditoriums}
              selectedDate={selectedDate}
              showAllDates={showAllDates}
            />
          </>
        )}
      </PageContent>
    </div>
  );
}
