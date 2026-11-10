import React, { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { checkAuthStatus } from "../../../services/api";

export default function AdminRoute() {
  const [status, setStatus] = useState("loading");
  const location = useLocation();

  useEffect(() => {
    let cancelled = false;

    async function verifyAdmin() {
      try {
        const result = await checkAuthStatus();

        if (cancelled) return;

        if (!result?.isAuthenticated) {
          setStatus("unauthenticated");
          return;
        }

        if (result.user?.role !== "admin") {
          setStatus("forbidden");
          return;
        }

        setStatus("authorized");
      } catch (error) {
        if (!cancelled) {
          setStatus("unauthenticated");
        }
      }
    }

    verifyAdmin();

    return () => {
      cancelled = true;
    };
  }, []);

  if (status === "loading") {
    return (
      <div className="state-message">Checking administrator access...</div>
    );
  }

  if (status === "unauthenticated") {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (status === "forbidden") {
    return (
      <div className="page-container">
        <div className="state-message error" role="alert">
          Access denied. Administrator access is required.
        </div>
      </div>
    );
  }

  return <Outlet />;
}
