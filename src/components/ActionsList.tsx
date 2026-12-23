"use client";

import type { ActionId, ActionItem } from "@/lib/types";
import { formatPoints } from "@/lib/format";

export interface ActionError {
  id: ActionId;
  desired: boolean;
  message: string;
}

interface ActionsListProps {
  actions: ActionItem[];
  pendingId: ActionId | null;
  error: ActionError | null;
  onToggle: (id: ActionId, done: boolean) => void;
  onRetry: (id: ActionId, desired: boolean) => void;
}

const EFFORT_LABEL: Record<ActionItem["effort"], string> = {
  low: "Low effort",
  medium: "Medium effort",
};

export function ActionsList({
  actions,
  pendingId,
  error,
  onToggle,
  onRetry,
}: ActionsListProps) {
  if (actions.length === 0) {
    return <p className="empty-state">No actions to show right now.</p>;
  }

  return (
    <ol className="actions-list">
      {actions.map((action, index) => {
        const pending = pendingId === action.id;
        return (
          <li key={action.id} className={`action${action.done ? " is-done" : ""}`}>
            <div className="action-row">
              <div className="action-main">
                <span className="action-rank" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="action-copy">
                  <h3 className="action-title">{action.title}</h3>
                  <p className="action-description">{action.description}</p>
                  <div className="action-chips">
                    {action.estimatedGain !== null ? (
                      <span className="chip chip--gain">
                        Estimated gain: +{formatPoints(action.estimatedGain)}
                      </span>
                    ) : (
                      <span className="chip chip--neutral">No point estimate</span>
                    )}
                    <span className="chip chip--effort">{EFFORT_LABEL[action.effort]}</span>
                  </div>
                </div>
              </div>
              <label className="done-toggle">
                <input
                  type="checkbox"
                  checked={action.done}
                  disabled={pending}
                  onChange={(event) => onToggle(action.id, event.target.checked)}
                />
                <span>{pending ? "Saving…" : action.done ? "Done" : "Mark done"}</span>
              </label>
            </div>
            {error && error.id === action.id ? (
              <div className="inline-error" role="alert">
                <span>Could not save: {error.message}</span>
                <button
                  type="button"
                  className="btn btn--small btn--secondary"
                  onClick={() => onRetry(error.id, error.desired)}
                >
                  Retry
                </button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
