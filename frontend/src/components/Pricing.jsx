import React from "react";

const priceGroups = [
  {
    title: "Normal",
    prices: [
      ["Adult, 2D movie", "€14.50*"],
      ["Adult, 3D movie", "€15.50*"],
      ["Child under 12, 2D movie", "€7.25"],
      ["Child under 12, 3D movie", "€7.75"],
    ],
  },
  {
    title: "Weekends and public holidays",
    prices: [
      ["Adult, 2D movie", "€16.00"],
      ["Adult, 3D movie", "€17.00"],
      ["Child under 12, 2D movie", "€8.00"],
      ["Child under 12, 3D movie", "€8.50"],
    ],
  },
];

export default function Pricing() {
  return (
    <main className="pricing-page">
      <div className="pricing-content">
        <div className="pricing-heading">
          <p className="pricing-eyebrow">RIO CINEMA</p>
          <h1>Ticket prices</h1>
          <p>Prices are valid for the time being.</p>
        </div>

        <div className="pricing-grid">
          {priceGroups.map(({ title, prices }) => (
            <section className="pricing-card" key={title}>
              <h2>{title}</h2>
              <ul>
                {prices.map(([label, price]) => (
                  <li key={label}>
                    <span>{label}</span>
                    <strong>{price}</strong>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <section className="pricing-discount">
          <h2>Discounts</h2>
          <p>
            Children under 12 receive 50% off the corresponding adult ticket price. Students, seniors and conscripts receive a 15% discount on
            regularly priced tickets every day of the week. Show a valid
            discount card when purchasing tickets at the cinema. For online
            purchases, your discount card may be requested when entering the
            auditorium.
          </p>
          <p className="pricing-note">
            * Discount applies to normal priced adult tickets.
          </p>
        </section>
      </div>

      <style>{`
        .pricing-page { min-height: 65vh; padding: 48px 24px 64px; color: #fff; }
        .pricing-content { width: min(100%, 980px); margin: 0 auto; }
        .pricing-heading { margin-bottom: 32px; }
        .pricing-eyebrow { color: #ffc700; font-size: .8rem; font-weight: 700; letter-spacing: .14em; margin-bottom: 8px; }
        .pricing-heading h1 { color: #ffc700; font-size: clamp(2rem, 4vw, 2.7rem); margin-bottom: 10px; }
        .pricing-heading > p:last-child { color: #d1d1d1; font-size: 1.05rem; }
        .pricing-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
        .pricing-card, .pricing-discount { background: #1b1b1b; border: 1px solid #454545; border-radius: 10px; padding: 24px; }
        .pricing-card h2, .pricing-discount h2 { color: #ffc700; font-size: 1.4rem; margin-bottom: 18px; }
        .pricing-card ul { list-style: none; margin: 0; padding: 0; }
        .pricing-card li { display: flex; justify-content: space-between; gap: 16px; padding: 13px 0; border-bottom: 1px solid #373737; }
        .pricing-card li:last-child { border-bottom: 0; padding-bottom: 0; }
        .pricing-card li strong { color: #ffc700; white-space: nowrap; }
        .pricing-discount { margin-top: 20px; }
        .pricing-discount p { color: #e2e2e2; line-height: 1.7; }
        .pricing-discount .pricing-note { color: #aaa; font-size: .9rem; margin: 12px 0 0; }
        @media (max-width: 700px) {
          .pricing-page { padding: 32px 16px 48px; }
          .pricing-grid { grid-template-columns: 1fr; }
          .pricing-card, .pricing-discount { padding: 20px; }
          .pricing-card li { align-items: flex-start; font-size: .95rem; }
        }
      `}</style>
    </main>
  );
}