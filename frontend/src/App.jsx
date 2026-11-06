import React from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import MainContent from "./components/MainContent";
import StatusPage from "./components/StatusPage";
import MovieDetails from "./components/MovieDetails";
import Success from "./components/Success";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<MainContent />} />
          <Route
            path="movies/on-screen"
            element={<MainContent category="on-screen" />}
          />
          <Route
            path="movies/upcoming"
            element={<MainContent category="upcoming" />}
          />
          <Route path="status" element={<StatusPage />} />
          <Route path="movies/:id" element={<MovieDetails />} />
          <Route path="/success" element={<Success />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
