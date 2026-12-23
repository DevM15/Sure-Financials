"use client";

import { useEffect, useState } from "react";
import type { DashboardResponse, DemoUser } from "@/lib/types";
import { api, ApiError } from "@/lib/apiClient";

interface ProfilePickerProps {
  notice: string | undefined;
  onSignedIn: (data: DashboardResponse) => void;
}

type UsersState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; users: DemoUser[] };

export function ProfilePicker({ notice, onSignedIn }: ProfilePickerProps) {
  const [usersState, setUsersState] = useState<UsersState>({ status: "loading" });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setUsersState({ status: "loading" });
    api
      .demoUsers()
      .then((users) => {
        if (!cancelled) setUsersState({ status: "ready", users });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setUsersState({
            status: "error",
            message: err instanceof ApiError ? err.message : "Could not load the demo profiles.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadAttempt]);

  async function handleSubmit() {
    if (selectedId === null || !consent || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await api.login(selectedId);
      await api.consent();
      const data = await api.dashboard();
      onSignedIn(data);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  const canContinue = selectedId !== null && consent && !submitting;

  return (
    <div className="page picker-page">
      <header className="topbar">
        <div className="shell topbar-inner">
          <span className="brand">
            <span className="brand-mark" aria-hidden="true" />
            CreditCoach
          </span>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="shell picker-main">
        <div className="picker-layout">
          <div className="picker-intro">
            <div className="hero">
              <p className="eyebrow">Credit coaching demo · All data is fictional</p>
              <h1>Understand your score. See what&rsquo;s hurting it. Know what to do next.</h1>
              <p className="hero-copy">
                Pick a demo profile, accept the consent notice and get an illustrative score with
                plain-language reasons and practical next steps.
              </p>
            </div>

            <p className="notice">
              <strong>Demo notice.</strong> This app uses fictional data. The score is an
              illustrative model with our own assumed weights and is not a bureau score.
            </p>
          </div>

          <div className="picker-panel">
            {notice ? (
              <p className="notice notice--confirm" role="status">
                {notice}
              </p>
            ) : null}

            {usersState.status === "loading" ? (
              <div className="card" role="status">
                <p>Loading demo profiles…</p>
              </div>
            ) : null}

            {usersState.status === "error" ? (
              <div className="card error-card" role="alert">
                <h2>Could not load demo profiles</h2>
                <p className="muted">{usersState.message}</p>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setLoadAttempt((attempt) => attempt + 1)}
                >
                  Retry
                </button>
              </div>
            ) : null}

            {usersState.status === "ready" && usersState.users.length === 0 ? (
              <div className="card error-card" role="status">
                <h2>No demo profiles available</h2>
                <p className="muted">Please try again in a moment.</p>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setLoadAttempt((attempt) => attempt + 1)}
                >
                  Retry
                </button>
              </div>
            ) : null}

            {usersState.status === "ready" && usersState.users.length > 0 ? (
              <form
                className="picker-form"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleSubmit();
                }}
              >
                <section className="card" aria-labelledby="pick-heading">
                  <h2 id="pick-heading" className="card-title">
                    <span className="step-number" aria-hidden="true">
                      1
                    </span>
                    Pick a demo profile
                  </h2>
                  <div className="profile-list" role="radiogroup" aria-labelledby="pick-heading">
                    {usersState.users.map((user) => {
                      const selected = selectedId === user.id;
                      return (
                        <label
                          key={user.id}
                          className={`profile-option${selected ? " is-selected" : ""}`}
                        >
                          <input
                            type="radio"
                            name="demo-profile"
                            value={user.id}
                            checked={selected}
                            disabled={submitting}
                            onChange={() => {
                              setSelectedId(user.id);
                              setSubmitError(null);
                            }}
                          />
                          <span className="profile-text">
                            <span className="profile-name">{user.name}</span>
                            <span className="profile-description">{user.description}</span>
                          </span>
                          {selected ? (
                            <span className="profile-check" aria-hidden="true">
                              Selected
                            </span>
                          ) : null}
                        </label>
                      );
                    })}
                  </div>
                </section>

                <section className="card" aria-labelledby="consent-heading">
                  <h2 id="consent-heading" className="card-title">
                    <span className="step-number" aria-hidden="true">
                      2
                    </span>
                    Consent notice
                  </h2>
                  <p className="consent-copy">
                    CreditCoach will use the profile you choose to calculate an illustrative score,
                    show suggested actions and save which actions you mark as done. Your consent
                    and completed actions are stored for this demo. You can delete them at any time
                    with &ldquo;Delete my data&rdquo; on the dashboard.
                  </p>
                  <label className="consent-check">
                    <input
                      type="checkbox"
                      checked={consent}
                      disabled={submitting}
                      onChange={(event) => {
                        setConsent(event.target.checked);
                        setSubmitError(null);
                      }}
                    />
                    <span>
                      I understand this is a fictional demo and I consent to CreditCoach using this
                      demo profile as described above.
                    </span>
                  </label>
                </section>

                {submitError ? (
                  <div className="error-banner" role="alert">
                    <p>{submitError}</p>
                    <button
                      type="button"
                      className="btn btn--small btn--secondary"
                      onClick={() => void handleSubmit()}
                      disabled={submitting}
                    >
                      Retry
                    </button>
                  </div>
                ) : null}

                <div className="picker-actions">
                  <button
                    type="submit"
                    className="btn btn--primary btn--large"
                    disabled={!canContinue}
                    aria-busy={submitting}
                  >
                    {submitting ? "Preparing your dashboard…" : "See my illustrative score"}
                  </button>
                  {!canContinue && !submitting ? (
                    <p className="picker-hint">
                      {selectedId === null && !consent
                        ? "Pick a profile and tick the consent box to continue."
                        : selectedId === null
                          ? "Pick a profile to continue."
                          : "Tick the consent box to continue."}
                    </p>
                  ) : null}
                </div>
              </form>
            ) : null}
          </div>
        </div>
      </main>

      <footer className="footer">
        <div className="shell footer-inner">
          <p>Demo only. All data is fictional. Not a bureau score.</p>
        </div>
      </footer>
    </div>
  );
}
