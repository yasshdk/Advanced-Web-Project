import logo2 from "../assets/logo2.png";
import atmosLogo from "../assets/atmos.png";

export default function CurtainBanner({ category }) {
  const titleText =
    category === "upcoming" ? "Upcoming Movies" : "Now Playing in Rio Cinema";

  return (
    <div className="cinema-curtain-banner">
      <div className="banner-content-wrapper">
        <div className="banner-text">
          <h2>{titleText}</h2>

          <p>
            {category === "upcoming"
              ? "Discover what is coming soon to our screens."
              : "Explore the latest movies on screen today."}
          </p>
        </div>

        <div className="banner-badges">
          <img
            src={atmosLogo}
            alt="Dolby Atmos"
            className="banner-atmos-logo"
          />

          <img
            src={logo2}
            alt="Family Owned & Operated"
            className="banner-family-badge"
          />
        </div>
      </div>
    </div>
  );
}
