import React, { useState } from "react";
import { Turnstile } from "@marsidev/react-turnstile";

export default function PrivateScreeningConfirmation({
  requestData,
  auditoriumName,
  onBack,
  onConfirm,
  submitting,
}) {
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaMessage, setCaptchaMessage] = useState("");
  const [captchaWidgetKey, setCaptchaWidgetKey] = useState(0);

  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;

  const cateringLabels = {
    none: "No catering",
    refreshments: "Basic refreshments – popcorn, sweets and soft drinks",
    buffet: "Buffet – savoury and sweet food",
    custom: "Custom catering",
  };

  const handleConfirm = () => {
    if (!captchaToken) {
      setCaptchaMessage("Please complete the CAPTCHA verification.");
      return;
    }

    setCaptchaMessage("");
    onConfirm(captchaToken);
  };

  return (
    <section className="container py-4">
      <h2>Review your private screening request</h2>
      <p>Please check your details before submitting.</p>

      <div className="private-screening-movie">
        {requestData.posterPath && (
          <img
            src={`https://image.tmdb.org/t/p/w300${requestData.posterPath}`}
            alt={`${requestData.movieTitle} poster`}
            className="private-screening-poster"
          />
        )}

        <div>
          <p>
            <strong>Movie:</strong>
          </p>
          <p>{requestData.movieTitle}</p>
        </div>
      </div>

      <div className="card bg-dark text-light border-secondary p-4">
        <p>
          <strong>Location:</strong> {requestData.location}
        </p>

        <p>
          <strong>Auditorium:</strong> {auditoriumName}
        </p>

        <p>
          <strong>Movie:</strong> {requestData.movieTitle}
        </p>

        <p>
          <strong>Preferred date:</strong>{" "}
          {requestData.earlyDateRequested
            ? "Earlier date requested – cinema will contact you"
            : requestData.preferredDate}
        </p>

        <p>
          <strong>Preferred start time:</strong>{" "}
          {requestData.preferredStartTime === "00:00"
            ? "00:00 (midnight)"
            : requestData.preferredStartTime}
        </p>

        <p>
          <strong>Guests:</strong> {requestData.guestCount}
        </p>

        <p>
          <strong>Company / group:</strong> {requestData.companyName}
        </p>

        <p>
          <strong>Y-tunnus:</strong> {requestData.yTunnus}
        </p>

        <p>
          <strong>Contact person:</strong> {requestData.contactPerson}
        </p>

        <p>
          <strong>Email:</strong> {requestData.email}
        </p>

        <p>
          <strong>Phone:</strong> {requestData.phone}
        </p>

        <p>
          <strong>Catering:</strong>{" "}
          {cateringLabels[requestData.cateringType] || requestData.cateringType}
        </p>

        {requestData.additionalNotes && (
          <p>
            <strong>Additional notes:</strong> {requestData.additionalNotes}
          </p>
        )}
      </div>

      <p className="mt-3">
        This is a request only. Your booking is not confirmed and no payment is
        required at this stage.
      </p>

      {/* Cloudflare Turnstile CAPTCHA */}
      <div className="my-4">
        {siteKey ? (
          <Turnstile
            key={captchaWidgetKey}
            siteKey={siteKey}
            onSuccess={(token) => {
              setCaptchaToken(token);
              setCaptchaMessage("");
            }}
            onExpire={() => {
              setCaptchaToken("");
              setCaptchaMessage(
                "CAPTCHA expired. Please complete the verification again.",
              );
            }}
            onError={() => {
              setCaptchaToken("");
              setCaptchaMessage(
                "CAPTCHA could not load. Please refresh and try again.",
              );
            }}
            options={{ theme: "dark" }}
          />
        ) : (
          <p className="text-danger">
            CAPTCHA is not configured. Please contact the cinema.
          </p>
        )}
      </div>

      {captchaMessage && <p className="text-warning">{captchaMessage}</p>}

      <div className="d-flex gap-2">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onBack}
          disabled={submitting}
        >
          Back
        </button>

        <button
          type="button"
          className="btn btn-warning"
          onClick={handleConfirm}
          disabled={submitting || !captchaToken || !siteKey}
        >
          {submitting ? "Submitting..." : "Submit request"}
        </button>
      </div>
    </section>
  );
}
