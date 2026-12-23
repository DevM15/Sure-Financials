import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { DashboardResponse } from "@creditcoach/shared";
import { api, ApiError, hasSessionHint } from "./api";
import { Dashboard } from "./components/Dashboard";
import { ProfilePicker } from "./components/ProfilePicker";

type View =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "picker"; notice: string | undefined }
  | { kind: "dashboard"; data: DashboardResponse };

export default function App() {
  const [view, setView] = useState<View>({ kind: "loading" });
  const [checkAttempt, setCheckAttempt] = useState(0);
  const focusMainOnNextView = useRef(false);

  useEffect(() => {
    let cancelled = false;
    if (!hasSessionHint()) {
      setView({ kind: "picker", notice: undefined });
      return () => {
        cancelled = true;
      };
    }
    setView({ kind: "loading" });
    api
      .dashboard()
      .then((data) => {
        if (!cancelled) setView({ kind: "dashboard", data });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setView({ kind: "picker", notice: undefined });
        } else {
          setView({
            kind: "error",
            message: err instanceof ApiError ? err.message : "Something went wrong. Please try again.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [checkAttempt]);

  useEffect(() => {
    if (focusMainOnNextView.current && (view.kind === "dashboard" || view.kind === "picker")) {
      focusMainOnNextView.current = false;
      document.getElementById("main")?.focus();
    }
  }, [view]);

  const handleSignedIn = useCallback((data: DashboardResponse) => {
    focusMainOnNextView.current = true;
    setView({ kind: "dashboard", data });
  }, []);

  const handleDeleted = useCallback(() => {
    focusMainOnNextView.current = true;
    setView({ kind: "picker", notice: "Your saved actions and consent were deleted." });
  }, []);

  let content: ReactNode;
  if (view.kind === "loading") {
    content = (
      <div className="state-screen">
        <span className="brand">
          <span className="brand-mark" aria-hidden="true" />
          CreditCoach
        </span>
        <main id="main" tabIndex={-1} className="card state-card" role="status">
          <p>Loading your dashboard…</p>
        </main>
      </div>
    );
  } else if (view.kind === "error") {
    content = (
      <div className="state-screen">
        <span className="brand">
          <span className="brand-mark" aria-hidden="true" />
          CreditCoach
        </span>
        <main id="main" tabIndex={-1} className="card state-card" role="alert">
          <h1>Could not load CreditCoach</h1>
          <p className="muted">{view.message}</p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setCheckAttempt((attempt) => attempt + 1)}
          >
            Try again
          </button>
        </main>
      </div>
    );
  } else if (view.kind === "picker") {
    content = <ProfilePicker notice={view.notice} onSignedIn={handleSignedIn} />;
  } else {
    content = <Dashboard data={view.data} onDeleted={handleDeleted} />;
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      {content}
    </>
  );
}
