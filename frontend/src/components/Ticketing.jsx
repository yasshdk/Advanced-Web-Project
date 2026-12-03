import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchNowPlayingMovies,
  fetchAuditoriums,
  submitPrivateScreeningRequest,
} from "../../services/api";
import PrivateScreeningConfirmation from "./PrivateScreeningConfirmation";

// Minimum 15 days ahead, using the visitor's local calendar date.
const minDate = () => {
  const date = new Date();
  date.setDate(date.getDate() + 15);

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

// Available start times: every 30 minutes from 12:00 to 23:30,
// plus midnight (00:00).
const START_TIMES = [
  ...Array.from({ length: 24 }, (_, index) => {
    const totalMinutes = 12 * 60 + index * 30;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }),
  "00:00",
];

// Handle different possible API response formats.
const extractAuditoriums = (response) => {
  if (Array.isArray(response)) return response;

  if (Array.isArray(response?.auditoriums)) {
    return response.auditoriums;
  }

  if (Array.isArray(response?.data)) {
    return response.data;
  }

  if (Array.isArray(response?.data?.auditoriums)) {
    return response.data.auditoriums;
  }

  if (Array.isArray(response?.data?.data)) {
    return response.data.data;
  }

  return [];
};

// Identify auditorium location using database fields,
// with ID and name as fallbacks.
const getAuditoriumLocation = (auditorium) => {
  const location = String(auditorium.location || auditorium.city || "")
    .trim()
    .toLowerCase();

  if (location === "oulu" || location === "tampere") {
    return location;
  }

  const id = String(auditorium.id || "").toLowerCase();
  const name = String(auditorium.name || "").toLowerCase();

  if (id.startsWith("oulu-") || name.startsWith("oulu:")) {
    return "oulu";
  }

  if (id.startsWith("tampere-") || name.startsWith("tampere:")) {
    return "tampere";
  }

  return "";
};

export default function Ticketing() {
  const navigate = useNavigate();

  const [movies, setMovies] = useState([]);
  const [auditoriums, setAuditoriums] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [step, setStep] = useState("form");

  const [formData, setFormData] = useState({
    location: "",
    auditoriumId: "",
    movieId: "",
    movieTitle: "",
    posterPath: "",
    preferredDate: "",
    earlyDateRequested: false,
    preferredStartTime: "",
    guestCount: "",
    companyName: "",
    contactPerson: "",
    email: "",
    confirmEmail: "",
    phone: "",
    yTunnus: "",
    cateringType: "",
    additionalNotes: "",
  });

  // Load movies and auditoriums.
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setError("");

      try {
        const [movieData, auditoriumData] = await Promise.all([
          fetchNowPlayingMovies(),
          fetchAuditoriums(),
        ]);

        console.log("AUDITORIUM API RESPONSE:", auditoriumData);

        const validMovies = (Array.isArray(movieData) ? movieData : []).filter(
          (movie) => {
            const id = Number(movie.tmdb_id);
            return Number.isSafeInteger(id) && id > 0;
          },
        );

        const validAuditoriums = extractAuditoriums(auditoriumData).filter(
          (auditorium) =>
            auditorium && auditorium.id !== undefined && auditorium.id !== null,
        );

        console.log("PROCESSED AUDITORIUMS:", validAuditoriums);

        setMovies(validMovies);
        console.log("PROCESSED MOVIES:", validMovies);
        console.log("NUMBER OF VALID MOVIES:", validMovies.length);
        setAuditoriums(validAuditoriums);
      } catch (err) {
        console.error("Unable to load private screening data:", err);
        setError("Unable to load movies and screens. Please refresh the page.");
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // Handle form changes.
  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;

    setFormData((previous) => {
      if (name === "location") {
        return {
          ...previous,
          location: value,
          auditoriumId: "",
        };
      }

      if (name === "movieTitle") {
        const selectedMovie = movies.find((movie) => movie.title === value);

        return {
          ...previous,
          movieId: selectedMovie ? String(selectedMovie.tmdb_id) : "",
          movieTitle: selectedMovie?.title || "",
          posterPath: selectedMovie?.poster_path || "",
        };
      }

      if (name === "earlyDateRequested") {
        return {
          ...previous,
          earlyDateRequested: checked,
          preferredDate: checked ? "" : previous.preferredDate,
        };
      }

      return {
        ...previous,
        [name]: type === "checkbox" ? checked : value,
      };
    });

    setError("");
  };

  // Only show auditoriums assigned to the selected city.
  const availableAuditoriums = auditoriums.filter(
    (auditorium) =>
      getAuditoriumLocation(auditorium) ===
      formData.location.trim().toLowerCase(),
  );

  const selectedAuditorium = availableAuditoriums.find(
    (auditorium) => String(auditorium.id) === String(formData.auditoriumId),
  );

  // Validate form and move to review.

  const handleReview = (event) => {
    event.preventDefault();

    console.log("REVIEW STARTED", formData);
    setError("");

    const requiredFields = [
      "location",
      "auditoriumId",
      "movieId",
      "movieTitle",
      "preferredStartTime",
      "guestCount",
      "companyName",
      "contactPerson",
      "email",
      "confirmEmail",
      "phone",
      "yTunnus",
      "cateringType",
    ];

    for (const field of requiredFields) {
      if (!String(formData[field]).trim()) {
        console.log("FAILED: REQUIRED FIELD:", field);
        setError("Please complete all required fields.");
        return;
      }
    }

    console.log("CHECK 1 PASSED");

    if (!formData.earlyDateRequested && !formData.preferredDate) {
      console.log("FAILED: PREFERRED DATE");
      setError("Please select a preferred date or request an earlier date.");
      return;
    }

    if (!formData.earlyDateRequested && formData.preferredDate < minDate()) {
      console.log("FAILED: DATE TOO EARLY");
      setError("Please select a date at least 15 days ahead.");
      return;
    }

    console.log("CHECK 2 PASSED");

    const selectedMovie = movies.find(
      (movie) => String(movie.tmdb_id) === String(formData.movieId),
    );

    if (!selectedMovie) {
      console.log("FAILED: MOVIE");
      setError("Please select a valid movie.");
      return;
    }

    console.log("CHECK 3 PASSED");

    if (
      formData.email.trim().toLowerCase() !==
      formData.confirmEmail.trim().toLowerCase()
    ) {
      console.log("FAILED: EMAILS DO NOT MATCH");
      setError("The email addresses do not match.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      console.log("FAILED: EMAIL FORMAT");
      setError("Please enter a valid email address.");
      return;
    }

    console.log("CHECK 4 PASSED");

    if (!/^\d{7}-\d$/.test(formData.yTunnus.trim())) {
      console.log("FAILED: Y-TUNNUS");
      setError("Please enter Y-tunnus in the format 1234567-8.");
      return;
    }

    console.log("CHECK 5 PASSED");

    const guestCount = Number(formData.guestCount);

    if (
      !Number.isSafeInteger(guestCount) ||
      guestCount < 20 ||
      guestCount > 200
    ) {
      console.log("FAILED: GUEST COUNT");
      setError("The number of guests must be between 20 and 200.");
      return;
    }

    console.log("CHECK 6 PASSED");

    if (!selectedAuditorium) {
      console.log("FAILED: AUDITORIUM", {
        auditoriumId: formData.auditoriumId,
        location: formData.location,
        availableAuditoriums,
      });
      setError("Please select a valid auditorium for your chosen city.");
      return;
    }

    if (guestCount > Number(selectedAuditorium.capacity)) {
      console.log("FAILED: AUDITORIUM CAPACITY");
      setError(
        `This screen can accommodate up to ${selectedAuditorium.capacity} guests.`,
      );
      return;
    }

    console.log("CHECK 7 PASSED");

    if (!START_TIMES.includes(formData.preferredStartTime)) {
      console.log("FAILED: START TIME", formData.preferredStartTime);
      setError("Please select a start time between 12:00 and midnight.");
      return;
    }

    console.log("CHECK 8 PASSED");
    console.log("MOVING TO REVIEW");

    setStep("review");
  };

  // Submit private screening request.
  const handleSubmit = async (captchaToken) => {
    if (submitting) return;

    const selectedMovie = movies.find(
      (movie) => String(movie.tmdb_id) === String(formData.movieId),
    );

    if (!selectedMovie) {
      setError("Please select a valid movie before submitting.");
      setStep("form");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const requestData = {
        auditoriumId: formData.auditoriumId,
        movieId: Number(selectedMovie.tmdb_id),
        requestedMovieTitle: selectedMovie.title,
        preferredDate: formData.earlyDateRequested
          ? null
          : formData.preferredDate,
        preferredStartTime: formData.preferredStartTime,
        guestCount: Number(formData.guestCount),
        companyName: formData.companyName.trim(),
        contactPerson: formData.contactPerson.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        location: formData.location,
        yTunnus: formData.yTunnus.trim(),
        cateringType: formData.cateringType,
        earlyDateRequested: formData.earlyDateRequested,
        refreshments: formData.cateringType !== "none",
        additionalNotes: formData.additionalNotes.trim(),
        captchaToken,
      };

      const result = await submitPrivateScreeningRequest(requestData);

      setSuccess(
        result.message || "Your private screening request has been submitted.",
      );

      setStep("success");
    } catch (err) {
      console.error("Private screening submission error:", err);

      setError(
        err.message || "Failed to submit your request. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Review screen.
  if (step === "review") {
    return (
      <main className="corporate-booking">
        <section className="cinema-curtain-banner">
          <h2>Private Screenings &amp; Corporate Bookings</h2>
          <p>
            Host your group at Rio Cinema. Normal requests must be made at least
            15 days ahead. Earlier-date requests can also be submitted.
          </p>
        </section>

        {error && <p className="booking-notice">{error}</p>}

        <PrivateScreeningConfirmation
          requestData={formData}
          auditoriumName={selectedAuditorium?.name || ""}
          onBack={() => setStep("form")}
          onConfirm={handleSubmit}
          submitting={submitting}
        />
      </main>
    );
  }

  // Success screen.
  if (step === "success") {
    return (
      <main className="corporate-booking">
        <section className="cinema-curtain-banner">
          <h2>Private Screenings &amp; Corporate Bookings</h2>
          <p>
            Host your group at Rio Cinema. Our team will contact you to discuss
            availability and pricing.
          </p>
        </section>

        <section className="corporate-booking-card">
          <h1>Request received!</h1>

          <p className="booking-intro">{success}</p>

          <p className="booking-notice">
            Your request is not yet a confirmed booking. Our cinema team will
            contact you to discuss availability and pricing.
          </p>

          <button
            type="button"
            className="booking-submit"
            onClick={() => navigate("/")}
          >
            Return to home page
          </button>
        </section>
      </main>
    );
  }

  // Main request form.
  return (
    <main className="corporate-booking">
      <section className="cinema-curtain-banner">
        <h2>Private Screenings &amp; Corporate Bookings</h2>
        <p>
          Host your group at Rio Cinema. Normal requests must be made at least
          15 days ahead. Our team will contact you to confirm details.
        </p>
      </section>

      <section className="corporate-booking-card">
        <h1>Request a Private Screening</h1>

        <p className="booking-intro">
          Send us your preferences and the cinema team will contact you. This
          request does not confirm a booking.
        </p>

        {error && <p className="booking-notice">{error}</p>}

        <form
          className="corporate-booking-form"
          onSubmit={(event) => {
            console.log("FORM SUBMIT EVENT FIRED");
            handleReview(event);
          }}
        >
          <label>
            Cinema location
            <select
              name="location"
              value={formData.location}
              onChange={handleChange}
              required
            >
              <option value="">Select a location</option>
              <option value="Oulu">Oulu</option>
              <option value="Tampere">Tampere</option>
            </select>
          </label>

          <label>
            Screen / auditorium
            <select
              name="auditoriumId"
              value={formData.auditoriumId}
              onChange={handleChange}
              required
              disabled={loading || !formData.location}
            >
              <option value="">
                {!formData.location
                  ? "Select a location first"
                  : loading
                    ? "Loading screens..."
                    : availableAuditoriums.length === 0
                      ? "No auditoriums found for this location"
                      : "Select an auditorium"}
              </option>

              {availableAuditoriums.map((auditorium) => (
                <option key={auditorium.id} value={auditorium.id}>
                  {auditorium.name} (capacity: {auditorium.capacity})
                </option>
              ))}
            </select>
            {formData.location &&
              !loading &&
              availableAuditoriums.length === 0 && (
                <small>
                  No matching auditoriums were received from the server. Check
                  the browser console for the AUDITORIUM API RESPONSE message.
                </small>
              )}
          </label>

          <label>
            Movie
            <select
              name="movieTitle"
              value={formData.movieTitle}
              onChange={handleChange}
              required
              disabled={loading || movies.length === 0}
            >
              <option value="">
                {loading
                  ? "Loading movies..."
                  : movies.length === 0
                    ? "No movies with valid IDs available"
                    : "Select a movie"}
              </option>

              {movies.map((movie) => (
                <option key={movie.tmdb_id} value={movie.title}>
                  {movie.title}
                </option>
              ))}
            </select>
          </label>

          <fieldset className="full-width">
            <legend>Preferred date</legend>

            <label className="radio-option">
              <input
                type="checkbox"
                name="earlyDateRequested"
                checked={formData.earlyDateRequested}
                onChange={handleChange}
              />
              I would like to request a date earlier than 15 days from today.
            </label>

            <label>
              Select preferred date
              <input
                type="date"
                name="preferredDate"
                min={minDate()}
                value={formData.preferredDate}
                onChange={handleChange}
                disabled={formData.earlyDateRequested}
                required={!formData.earlyDateRequested}
              />
            </label>

            {formData.earlyDateRequested && (
              <small>
                The calendar is disabled. Our team will contact you to arrange
                an earlier date.
              </small>
            )}
          </fieldset>

          <label>
            Preferred start time
            <select
              name="preferredStartTime"
              value={formData.preferredStartTime}
              onChange={handleChange}
              required
            >
              <option value="">Select a start time</option>

              {START_TIMES.map((time) => (
                <option key={time} value={time}>
                  {time === "00:00" ? "00:00 (midnight)" : time}
                </option>
              ))}
            </select>
          </label>

          <label>
            Estimated number of guests
            <input
              type="number"
              name="guestCount"
              min="20"
              max={Math.min(200, Number(selectedAuditorium?.capacity || 200))}
              value={formData.guestCount}
              onChange={handleChange}
              required
              placeholder="e.g. 80"
            />
            {selectedAuditorium && (
              <small>
                Minimum 20 guests. This auditorium's capacity is{" "}
                {selectedAuditorium.capacity}.
              </small>
            )}
          </label>

          <label>
            Company / group name
            <input
              name="companyName"
              value={formData.companyName}
              onChange={handleChange}
              required
            />
          </label>

          <label>
            Finnish Business ID (Y-tunnus)
            <input
              name="yTunnus"
              value={formData.yTunnus}
              onChange={handleChange}
              placeholder="1234567-8"
              pattern="[0-9]{7}-[0-9]"
              required
            />
          </label>

          <label>
            Contact person
            <input
              name="contactPerson"
              autoComplete="name"
              value={formData.contactPerson}
              onChange={handleChange}
              required
            />
          </label>

          <label>
            Phone number
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              value={formData.phone}
              onChange={handleChange}
              required
            />
          </label>

          <label>
            Email address
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </label>

          <label>
            Confirm email address
            <input
              type="email"
              name="confirmEmail"
              value={formData.confirmEmail}
              onChange={handleChange}
              required
            />
          </label>

          <label className="full-width">
            Catering
            <select
              name="cateringType"
              value={formData.cateringType}
              onChange={handleChange}
              required
            >
              <option value="">Select a catering option</option>
              <option value="none">No catering</option>
              <option value="refreshments">
                Basic refreshments – popcorn, sweets and soft drinks
              </option>
              <option value="buffet">Buffet – savoury and sweet food</option>
              <option value="custom">Custom catering</option>
            </select>
          </label>

          <label className="full-width">
            Additional notes (optional)
            <textarea
              name="additionalNotes"
              rows="4"
              value={formData.additionalNotes}
              onChange={handleChange}
              placeholder="Buffet preferences, allergies, dietary requirements, custom catering requests or other information..."
            />
          </label>

          <p className="booking-notice full-width">
            Submitting this form is a request only. Your booking is not
            confirmed and no payment is required at this stage.
          </p>

          <button
            type="submit"
            className="booking-submit"
            disabled={
              loading ||
              submitting ||
              movies.length === 0 ||
              auditoriums.length === 0
            }
          >
            Review screening request
          </button>
        </form>
      </section>
    </main>
  );
}
