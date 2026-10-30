import React from "react";

export default function Footer() {
  return (
    <footer
      style={{
        textAlign: "center",
        padding: "20px",
        borderTop: "1px solid #ddd",
        backgroundColor: "#f9f9f9",
        color: "#666",
        fontSize: "0.9rem",
      }}
    >
      <p>© {new Date().getFullYear()} Rio Cinema. All rights reserved.</p>
    </footer>
  );
}
