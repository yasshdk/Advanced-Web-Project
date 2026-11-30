import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchNowPlayingMovies,
  fetchAuditoriums,
  submitPrivateScreeningRequest,
} from "../../services/api";
import PrivateScreeningConfirmation from "./PrivateScreeningConfirmation";

const minDate = () => {
  const date = new Date();
  date.setDate(date.getDate() + 14);

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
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
    auditoriumId: "",
    movieId: "",
    movieTitle: "",
    posterPath: "",
    preferredDate: "",
    preferredStartTime: "",
    guestCount: "",
    companyName: "",
    contactPerson: "",
    email: "",
    phone: "",
    refreshments: "",
    additionalNotes: "",
  });

  // Load movies and auditoriums
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setError("");

      try {
        const [movieData, auditoriumData] = await Promise.all([
          fetchNowPlayingMovies(),
          fetchAuditoriums(),
        ]);

        // Only include movies with valid positive integer TMDB IDs.
        const validMovies = (Array.isArray(movieData) ? movieData : []).filter(
          (movie) => {
            const id = Number(movie.tmdb_id);
            return Number.isSafeInteger(id) && id > 0;
          },
        );

        setMovies(validMovies);
        setAuditoriums(Array.isArray(auditoriumData) ? auditoriumData : []);
      } catch (err) {
        console.error("Unable to load private screening data:", err);
        setError("Unable to load movies and screens. Please refresh the page.");
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // Handle form changes
  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => {
      if (name === "movieTitle") {
        const selectedMovie = movies.find((movie) => movie.title === value);

        return {
          ...previous,
          movieId: selectedMovie ? String(selectedMovie.tmdb_id) : "",
          movieTitle: selectedMovie?.title || "",
          posterPath: selectedMovie?.poster_path || "",
        };
      }

      return {
        ...previous,
        [name]: value,
      };
    });

    setError("");
  };

  // Find selected auditorium
  const selectedAuditorium = auditoriums.find(
    (auditorium) => auditorium.id === formData.auditoriumId,
  );

  // Validate form and move to review
  const handleReview = (event) => {
    event.preventDefault();
    setError("");

    const requiredFields = [
      "auditoriumId",
      "movieId",
      "movieTitle",
      "preferredDate",
      "preferredStartTime",
      "guestCount",
      "companyName",
      "contactPerson",
      "email",
      "phone",
      "refreshments",
    ];

    for (const field of requiredFields) {
      if (!String(formData[field]).trim()) {
        setError("Please complete all required fields.");
        return;
      }
    }

    const selectedMovie = movies.find(
      (movie) => String(movie.tmdb_id) === String(formData.movieId),
    );

    if (!selectedMovie) {
      setError("Please select a valid movie.");
      return;
    }

    if (formData.preferredDate < minDate()) {
      setError("Please select a date at least 14 days ahead.");
      return;
    }

    const guestCount = Number(formData.guestCount);

    if (!Number.isSafeInteger(guestCount) || guestCount < 1) {
      setError("Please enter a valid number of guests.");
      return;
    }

    if (!selectedAuditorium) {
      setError("Please select a valid screen.");
      return;
    }

    if (guestCount > Number(selectedAuditorium.capacity)) {
      setError(
        `This screen can accommodate up to ${selectedAuditorium.capacity} guests.`,
      );
      return;
    }

    setStep("review");
  };

  // Submit private screening request
  const handleSubmit = async () => {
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
        preferredDate: formData.preferredDate,
        preferredStartTime: formData.preferredStartTime,
        guestCount: Number(formData.guestCount),
        companyName: formData.companyName.trim(),
        contactPerson: formData.contactPerson.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        refreshments: formData.refreshments === "yes",
        additionalNotes: formData.additionalNotes.trim(),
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

  // Review screen
  if (step === "review") {
    return (
      <main className="corporate-booking">
        <section className="cinema-curtain-banner">
          <h2>Private Screenings &amp; Corporate Bookings</h2>
          <p>
            Host your group at Rio Cinema. Request your screening at least two
            weeks ahead; our team will confirm availability and pricing.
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

  // Success screen
  if (step === "success") {
    return (
      <main className="corporate-booking">
        <section className="cinema-curtain-banner">
          <h2>Private Screenings &amp; Corporate Bookings</h2>
          <p>
            Host your group at Rio Cinema. Request your screening at least two
            weeks ahead; our team will confirm availability and pricing.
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

  // Main request form
  return (
    <main className="corporate-booking">
      <section className="cinema-curtain-banner">
        <h2>Private Screenings &amp; Corporate Bookings</h2>
        <p>
          Host your group at Rio Cinema. Request your screening at least two
          weeks ahead; our team will confirm availability and pricing.
        </p>
      </section>

      <section className="corporate-booking-card">
        <h1>Request a Private Screening</h1>

        <p className="booking-intro">
          Send us your preferences and the cinema team will contact you. This
          request does not confirm a booking.
        </p>

        {error && <p className="booking-notice">{error}</p>}

        <form className="corporate-booking-form" onSubmit={handleReview}>
          <label>
            Screen / location
            <select
              name="auditoriumId"
              value={formData.auditoriumId}
              onChange={handleChange}
              required
              disabled={loading}
            >
              <option value="">
                {loading ? "Loading screens..." : "Select a screen"}
              </option>

              {auditoriums.map((auditorium) => (
                <option key={auditorium.id} value={auditorium.id}>
                  {auditorium.name}
                </option>
              ))}
            </select>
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

          <label>
            Preferred date
            <input
              type="date"
              name="preferredDate"
              min={minDate()}
              value={formData.preferredDate}
              onChange={handleChange}
              onClick={(event) => {
                try {
                  event.currentTarget.showPicker?.();
                } catch (err) {
                  // Browser does not support opening the picker here.
                }
              }}
              required
            />
          </label>

          <label>
            Preferred start time
            <input
              type="time"
              name="preferredStartTime"
              value={formData.preferredStartTime}
              onChange={handleChange}
              required
            />
          </label>

          <label>
            Estimated number of guests
            <input
              type="number"
              name="guestCount"
              min="1"
              max={selectedAuditorium?.capacity || undefined}
              value={formData.guestCount}
              onChange={handleChange}
              required
              placeholder="e.g. 80"
            />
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
            Email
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

          <fieldset>
            <legend>Refreshments required?</legend>

            <label className="radio-option">
              <input
                type="radio"
                name="refreshments"
                value="yes"
                checked={formData.refreshments === "yes"}
                onChange={handleChange}
                required
              />
              Yes
            </label>

            <label className="radio-option">
              <input
                type="radio"
                name="refreshments"
                value="no"
                checked={formData.refreshments === "no"}
                onChange={handleChange}
              />
              No
            </label>

            <small>
              You may change your refreshments choice up to 24 hours before the
              screening.
            </small>
          </fieldset>

          <label className="full-width">
            Additional notes (optional)
            <textarea
              name="additionalNotes"
              rows="3"
              value={formData.additionalNotes}
              onChange={handleChange}
            />
          </label>

          <p className="booking-notice full-width">
            Submitting this form is a request only. The cinema team will contact
            you to confirm details.
          </p>

          <button
            type="submit"
            className="booking-submit"
            disabled={
              loading ||
              submitting ||
              auditoriums.length === 0 ||
              movies.length === 0
            }
          >
            Review screening request
          </button>
        </form>
      </section>
    </main>
  );
}
