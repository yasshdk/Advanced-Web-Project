import React from "react";

export default function RioDetails() {
  const stories = [
    ["The cinema experience", "From the latest releases to shared moments with family and friends, enjoy the atmosphere of a night at the movies."],
    ["Made for gathering", "Our family-owned theatres welcome movie lovers of all ages in Oulu and Tampere."],
    ["Your occasion, our screen", "Bring your group together with private screenings and corporate events."],
  ];

  return (
    <main style={{ color: "#fff", background: "radial-gradient(ellipse at top, #510707 0, #15100e 48%, #101010 78%)", padding: "64px 24px 80px" }}>
      <section style={{ maxWidth: 1000, margin: "auto" }}>
        <p style={{ color: "#ffc700", letterSpacing: 4, textTransform: "uppercase", fontSize: 13 }}>Family owned · Oulu &amp; Tampere</p>
        <h1 style={{ fontSize: "clamp(2.5rem, 7vw, 5rem)", margin: "12px 0", fontFamily: "Georgia, serif" }}>A little more <span style={{ color: "#ffc700" }}>magic</span> in every movie.</h1>
        <p style={{ maxWidth: 650, color: "#ddd", fontSize: 18, lineHeight: 1.8 }}>Rio Cinema brings people together through the big-screen experience, with welcoming theatres in Oulu and Tampere.</p>
        <div style={{ height: 3, width: 90, background: "#ffc700", margin: "32px 0" }} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 18 }}>
          {stories.map(([title, copy]) => <article key={title} style={{ padding: 24, background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,199,0,.38)", borderRadius: 8, boxShadow: "0 12px 30px #0005" }}>
            <h2 style={{ color: "#ffc700", fontFamily: "Georgia, serif", fontSize: 23 }}>{title}</h2>
            <p style={{ color: "#ddd", lineHeight: 1.7, margin: "12px 0 0" }}>{copy}</p>
          </article>)}
        </div>
      </section>
    </main>
  );
}
