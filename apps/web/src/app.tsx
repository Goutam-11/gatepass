import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router";
import { ApiError } from "./api/client";
import { AuthProvider } from "./auth/AuthContext";
import { AppLayout } from "./components/AppLayout";
import { AuthLayout } from "./components/AuthLayout";
import { RequireAuth } from "./components/RequireAuth";
import { BookingsPage } from "./routes/BookingsPage";
import { DashboardPage } from "./routes/DashboardPage";
import { EventPage } from "./routes/EventPage";
import { LoginPage } from "./routes/LoginPage";
import { NotFoundPage } from "./routes/NotFoundPage";
import { OrganizerPage } from "./routes/OrganizerPage";
import { RegisterPage } from "./routes/RegisterPage";

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // A 4xx is an answer, not a transient failure; retrying a 401 or a 400
        // only delays the state the screen is supposed to show.
        retry: (failureCount, error) =>
          failureCount < 2 && !(error instanceof ApiError && error.status < 500),
      },
    },
  });
}

export function App() {
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>

            <Route element={<AppLayout />}>
              <Route path="/" element={<DashboardPage />} />
              {/* Public detail page: the booking form lives here, not in a modal. */}
              <Route path="/events/:id" element={<EventPage />} />
              <Route
                path="/bookings"
                element={
                  <RequireAuth>
                    <BookingsPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/organizer"
                element={
                  <RequireAuth>
                    <OrganizerPage />
                  </RequireAuth>
                }
              />
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
