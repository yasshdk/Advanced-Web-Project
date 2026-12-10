import React from "react";
import "./ChristmasDecoration.css";

export default function ChristmasDecoration() {
  const snowflakes = Array.from({ length: 45 }, (_, i) => ({
    id: i,
    left: `${(i * 37 + 13) % 100}%`,
    delay: `${(i * 0.73) % 12}s`,
    duration: `${18 + ((i * 1.17) % 12)}s`,
    size: `${4 + ((i * 13) % 8)}px`,
    opacity: 0.35 + ((i * 7) % 6) * 0.1,
  }));

  const lights = Array.from({ length: 24 }, (_, i) => {
    const x = (i / 23) * 1000;
    const position = (x % 250) / 250;
    const y = 40 * 4 * position * (1 - position);

    return {
      id: i,
      left: `${(i / 23) * 100}%`,
      top: `${y}px`,
    };
  });

  return (
    <div className="christmas-decoration">
      <div className="christmas-snow" aria-hidden="true">
        {snowflakes.map((snow) => (
          <span
            key={snow.id}
            className="snowflake"
            style={{
              left: snow.left,
              animationDelay: snow.delay,
              animationDuration: snow.duration,
              width: snow.size,
              height: snow.size,
              opacity: snow.opacity,
            }}
          />
        ))}
      </div>

      <div className="christmas-lights" aria-hidden="true">
        <svg
          className="christmas-cable"
          viewBox="0 0 1000 45"
          preserveAspectRatio="none"
        >
          <path
            d="M 0 0 Q 125 80 250 0 Q 375 80 500 0 Q 625 80 750 0 Q 875 80 1000 0"
            fill="none"
            stroke="#d9b64c"
            strokeWidth="1.5"
          />
        </svg>

        {lights.map((light) => (
          <div
            key={light.id}
            className="christmas-light-unit"
            style={{
              left: light.left,
              top: light.top,
            }}
          >
            <span className="light-wire" />
            <span className="light-socket" />
            <span className={`christmas-bulb bulb-${light.id % 4}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
