import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";

export default function Layout() {
  const [selectedScreen, setSelectedScreen] = useState("all");
  return (
    <div
      style={{
        fontFamily: "Arial, sans-serif",
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
      }}
    >
      <Header selectedScreen={selectedScreen} onScreenChange={setSelectedScreen} />
      <div style={{ flex: 1 }}>
        <Outlet context={{ selectedScreen, setSelectedScreen }} />
      </div>
      <Footer />
    </div>
  );
}
