import { useState, useEffect } from "react";

function App() {
  const [backendData, setBackendData] = useState({
    message: "Loading...",
    database: "Loading...",
  });

  useEffect(() => {
    // Calling backend service running inside docker network / host mapping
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
    <div
      style={{
        fontFamily: "Arial, sans-serif",
        textAlign: "center",
        marginTop: "50px",
      }}
    >
      <h1>🎬 Hello World - Movie Theater Project</h1>
      <p>Frontend is successfully running with React & Vite!</p>

      <div
        style={{
          background: "#f4f4f4",
          padding: "20px",
          margin: "20px auto",
          width: "50%",
          borderRadius: "8px",
        }}
      >
        <h3>Backend Status Response:</h3>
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

export default App;
