import React, { useEffect, useState } from "react";
import { fetchNowPlayingMovies } from "../../services/api";

const screens = ["Oulu: Pohjola Sali", "Oulu: Revontuli Studio", "Tampere: Hervanta Arena", "Tampere: Koski Studio"];
const minDate = () => {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export default function Ticketing() {
  const [movies, setMovies] = useState([]);
  useEffect(() => { fetchNowPlayingMovies().then(setMovies); }, []);

  return <main className="corporate-booking">
    <section className="cinema-curtain-banner">
      <h2>Private Screenings &amp; Corporate Bookings</h2>
      <p>Host your group at Rio Cinema. Request your screening at least two weeks ahead; our team will confirm availability and pricing.</p>
    </section>
    <section className="corporate-booking-card">
      <h1>Request a Private Screening</h1>
      <p className="booking-intro">Send us your preferences and the cinema team will contact you. This request does not confirm a booking.</p>
      <form className="corporate-booking-form">
        <label>Screen / location<select required defaultValue=""><option value="" disabled>Select a screen</option>{screens.map(screen => <option key={screen}>{screen}</option>)}</select></label>
        <label>Movie<select required defaultValue=""><option value="" disabled>Select a movie</option>{movies.map(movie => <option key={movie.id}>{movie.title}</option>)}<option>Other / discuss with cinema</option></select></label>
        <label>Preferred date<input type="date" min={minDate()} required /></label>
        <label>Preferred start time<input type="time" required /></label>
        <label>Estimated number of guests<input type="number" min="1" required placeholder="e.g. 80" /></label>
        <label>Company / group name<input required /></label>
        <label>Contact person<input autoComplete="name" required /></label>
        <label>Email<input type="email" autoComplete="email" required /></label>
        <label>Phone number<input type="tel" autoComplete="tel" required /></label>
        <fieldset><legend>Refreshments required?</legend><label className="radio-option"><input type="radio" name="refreshments" value="yes" required /> Yes</label><label className="radio-option"><input type="radio" name="refreshments" value="no" /> No</label><small>You may change your refreshments choice up to 24 hours before the screening.</small></fieldset>
        <label className="full-width">Additional notes (optional)<textarea rows="3" /></label>
        <p className="booking-notice full-width">Submitting this form is a request only. The cinema team will contact you to confirm details.</p>
        <button type="button" className="booking-submit">Send screening request</button>
      </form>
    </section>
  </main>;
}