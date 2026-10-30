import React from "react";

export default function MainContent({ category }) {
  const page = category === "on-screen"
    ? { title: "On Screen", description: "Movies currently showing at the selected theater will appear here." }
    : category === "upcoming"
      ? { title: "Upcoming Movies", description: "Movies coming soon to the selected theater will appear here." }
      : { title: "🎬 Welcome to Rio Cinema", description: "Select your theater and explore our movies above." };

  return (
    <main style={{ padding: "40px 20px", textAlign: "center" }}>
      <h2>{page.title}</h2>
      <p>{page.description}</p>
    </main>
  );
}
