import React, { useState, useEffect } from "react";

export default function StatusPage() {
  const [backendData, setBackendData] = useState({
    message: "Loading...",
    database: "Loading...",
  });

  useEffect(() => {
    fetch("http://localhost:5000/")
      .then((res) => res.json())
      .then((data) => setBackendData(data))
      .catch((err) =>
        setBackendData({
          message: "Error connecting to backend",
          database: err.toString(),
        }),
      );
  }, []);

  return (
    <div className="status-page-container">
      <h2>System Status</h2>
      <div className="status-card">
        <p>
          <strong>Message:</strong> {backendData.message}
        </p>
        <p>
          <strong>Database:</strong> {backendData.database}
        </p>
      </div>
    </div>
  );
}
