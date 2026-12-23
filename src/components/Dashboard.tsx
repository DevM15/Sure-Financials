"use client";

import { useState } from "react";
import type { ActionId, ActionItem, DashboardResponse } from "@/lib/types";
import { api, ApiError } from "@/lib/apiClient";
import { ActionsList, type ActionError } from "./ActionsList";
import { FactorsList } from "./FactorsList";
import { ScoreCard } from "./ScoreCard";
import { Simulator } from "./Simulator";

interface DashboardProps {
  data: DashboardResponse;
  onDeleted: () => void;
}

export function Dashboard({ data, onDeleted }: DashboardProps) {
  const [actions, setActions] = useState<ActionItem[]>(data.actions);
  const [pendingId, setPendingId] = useState<ActionId | null>(null);
  const [actionError, setActionError] = useState<ActionError | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function saveAction(id: ActionId, done: boolean) {
    setPendingId(id);
    setActionError(null);
    setActions((current) => current.map((a) => (a.id === id ? { ...a, done } : a)));
    try {
      await api.setAction(id, done);
      setPendingId(null);
    } catch (err) {
      setActions((current) => current.map((a) => (a.id === id ? { ...a, done: !done } : a)));
      setActionError({
        id,
        desired: done,
        message: err instanceof ApiError ? err.message : "Something went wrong.",
      });
      setPendingId(null);
    }
  }

  async function deleteData() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteMyData();
      onDeleted();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : "Something went wrong.");
      setDeleting(false);
    }
  }

  function handleDeleteClick() {
    if (deleting) return;
    if (window.confirm("Delete your saved actions and consent, then log out?")) {
      void deleteData();
    }
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="shell topbar-inner">
          <span className="brand">
            <span className="brand-mark" aria-hidden="true" />
            CreditCoach
          </span>
          <div className="topbar-right">
            <span className="topbar-profile">{data.user.name}</span>
            <button
              type="button"
              className="btn btn--danger-ghost"
              onClick={handleDeleteClick}
              disabled={deleting}
            >
              {deleting ? "Deleting…" : "Delete my data"}
            </button>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="shell dashboard-main">
        {deleteError ? (
          <div className="error-banner" role="alert">
            <p>Could not delete your data. {deleteError}</p>
            <button
              type="button"
              className="btn btn--small btn--secondary"
              onClick={() => void deleteData()}
              disabled={deleting}
            >
              Retry
            </button>
          </div>
        ) : null}

        <ScoreCard data={data} />

        <div className="dashboard-grid">
          <section className="card panel" aria-labelledby="actions-heading">
            <div className="panel-head">
              <h2 id="actions-heading">Next actions</h2>
              <p className="panel-note">
                Ranked by estimated point gain. Marking an action done saves it against your
                profile; it does not change your score.
              </p>
            </div>
            <ActionsList
              actions={actions}
              pendingId={pendingId}
              error={actionError}
              onToggle={saveAction}
              onRetry={(id, done) => void saveAction(id, done)}
            />
          </section>

          <section className="card panel" aria-labelledby="factors-heading">
            <div className="panel-head">
              <h2 id="factors-heading">What&rsquo;s shaping your score</h2>
              <p className="panel-note">
                Five factors, each with a status and the reason behind it. Weights are our own
                assumption for this illustrative model.
              </p>
            </div>
            <FactorsList factors={data.factors} />
          </section>
        </div>

        <Simulator currentScore={data.score} defaults={data.simulator} />
      </main>

      <footer className="footer">
        <div className="shell footer-inner">
          <p>
            Demo only. All data is fictional. CreditCoach uses an illustrative model with our own
            assumed weights — not a bureau score.
          </p>
        </div>
      </footer>
    </div>
  );
}
