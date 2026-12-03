import React from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";

import Layout from "./components/Layout";
import MainContent from "./components/MainContent";
import StatusPage from "./components/StatusPage";
import Pricing from "./components/Pricing";
import MovieDetails from "./components/MovieDetails";
import Success from "./components/Success";
import LoginPage from "./components/auth/LoginPage";
import AdminRoute from "./components/auth/AdminRoute";
import ChatWidget from "./components/ChatWidget";

import AdminDashboard from "./components/pages/AdminDashboard";
import AdminMovieImport from "./components/pages/AdminMovieImport";
import AdminMovieManagement from "./components/pages/AdminMovieManagement";
import AdminShowtimeScheduler from "./components/pages/AdminShowtimeScheduler";
import AdminPrivateScreenings from "./components/pages/AdminPrivateScreenings";
import AdminMasterTimeLine from "./components/pages/AdminMasterTimeLine";
import BusinessRules from "./components/pages/BusinessRules";

import CashierDashboard from "./components/pages/CashierDashboard";
import UserProfile from "./components/pages/UserProfile";
import Ticketing from "./components/Ticketing";
import RioDetails from "./components/RioDetails";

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
          <Route path="pricing" element={<Pricing />} />
          <Route path="rio" element={<RioDetails />} />
          <Route path="movies/:id" element={<MovieDetails />} />
          <Route path="success" element={<Success />} />
          <Route path="login" element={<LoginPage />} />

          {/* Protected administrator pages */}
          <Route element={<AdminRoute />}>
            <Route path="admin/dashboard" element={<AdminDashboard />} />

            <Route path="admin/movies/import" element={<AdminMovieImport />} />

            <Route
              path="admin/movies/manage"
              element={<AdminMovieManagement />}
            />

            <Route
              path="admin/showtimes"
              element={<AdminShowtimeScheduler />}
            />
          </Route>
          <Route
            path="/admin/private-screenings"
            element={<AdminPrivateScreenings />}
          />
          <Route
            path="/admin/master-schedule"
            element={<AdminMasterTimeLine />}
          />

          <Route path="admin/business-rules" element={<BusinessRules />} />

          {/* Other role-based pages */}
          <Route path="cashier/dashboard" element={<CashierDashboard />} />

          <Route path="profile" element={<UserProfile />} />
          <Route path="tickets" element={<Ticketing />} />
          <Route path="others" element={<Ticketing />} />
        </Route>
      </Routes>
      {/* Global chat widget */}
      <ChatWidget />
    </BrowserRouter>
  );
}
