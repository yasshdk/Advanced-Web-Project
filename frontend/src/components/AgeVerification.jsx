import React from "react";

export default function AgeVerification({ requiredAge, onVerify, onDeny }) {
  return (
    <div className="border border-secondary rounded p-4 mb-4 text-light bg-dark">
      <div className="text-center mb-4">
        <div className="mb-2">
          <span style={{ fontSize: "2.5rem" }}>🛡️</span>
        </div>

        <h4 className="text-warning fw-bold">Finnish Age Verification</h4>

        <h5 className="mt-3">This movie is rated {requiredAge}</h5>

        <p className="text-light opacity-75">
          Please select one of the following options.
        </p>
      </div>

      <button
        type="button"
        className="btn btn-outline-success w-100 mb-3 p-3"
        onClick={onVerify}
      >
        <strong>✓ I meet the age requirement</strong>
        <small className="d-block mt-1">
          I am {requiredAge} years old or older.
        </small>
      </button>

      <button
        type="button"
        className="btn btn-outline-danger w-100 p-3"
        onClick={onDeny}
      >
        <strong>✕ I do not meet the age requirement</strong>
        <small className="d-block mt-1">I am younger than {requiredAge}.</small>
      </button>

      <p className="text-secondary text-center small mt-3 mb-0">
        Development simulation only. This does not verify your identity.
      </p>
    </div>
  );
}
