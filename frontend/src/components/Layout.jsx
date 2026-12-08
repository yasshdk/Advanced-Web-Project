import React, { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";
import { fetchPublicSettings } from "../../services/api";

export default function Layout() {
  const [christmasMode, setChristmasMode] = useState(false);

  useEffect(() => {
    let active = true;

    const loadSettings = async () => {
      try {
        const settings = await fetchPublicSettings();

        if (!active) return;

        setChristmasMode(settings.christmasMode === true);
      } catch (error) {
        console.error("Could not load Christmas settings:", error);

        if (active) {
          setChristmasMode(false);
        }
      }
    };

    loadSettings();

    return () => {
      active = false;
    };
  }, []);

  return (
    <div
      style={{
        fontFamily: "Arial, sans-serif",
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
      }}
    >
      <Header christmasMode={christmasMode} />

      <main style={{ flex: 1 }}>
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}
