"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { SimulateResponse, SimulatorDefaults } from "@/lib/types";
import { api, ApiError } from "@/lib/apiClient";
import { formatRupees, formatSignedDelta } from "@/lib/format";

interface SimulatorProps {
  currentScore: number;
  defaults: SimulatorDefaults;
}

type Status = "idle" | "loading" | "ready" | "error";

export function Simulator({ currentScore, defaults }: SimulatorProps) {
  const maxBalance = Math.max(0, defaults.cardLimit);
  const initialBalance = Math.min(maxBalance, defaults.cardBalance);
  const initialLate = Math.min(6, defaults.latePayments);
  const initialEnquiries = Math.min(6, defaults.enquiries);

  const [cardBalance, setCardBalance] = useState(initialBalance);
  const [latePayments, setLatePayments] = useState(initialLate);
  const [enquiries, setEnquiries] = useState(initialEnquiries);
  const [estimate, setEstimate] = useState<SimulateResponse>({ score: currentScore, delta: 0 });
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const balanceId = useId();
  const lateId = useId();
  const enquiriesId = useId();
  const requestId = useRef(0);

  const balanceStep =
    maxBalance >= 1000 ? 1000 : maxBalance > 0 ? Math.max(1, Math.floor(maxBalance / 40)) : 1;
  const isDefault =
    cardBalance === initialBalance &&
    latePayments === initialLate &&
    enquiries === initialEnquiries;

  useEffect(() => {
    if (!touched) return;

    const controller = new AbortController();
    const myRequest = ++requestId.current;

    const timer = window.setTimeout(() => {
      setStatus("loading");
      setError(null);
      api
        .simulate({ cardBalance, latePayments, enquiries }, controller.signal)
        .then((result) => {
          if (myRequest !== requestId.current || controller.signal.aborted) return;
          setEstimate(result);
          setStatus("ready");
        })
        .catch((err: unknown) => {
          if (myRequest !== requestId.current || controller.signal.aborted) return;
          setError(
            err instanceof ApiError
              ? err.message
              : "Could not update the estimate. Please try again.",
          );
          setStatus("error");
        });
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [cardBalance, latePayments, enquiries, touched, retryCount]);

  function handleReset() {
    setCardBalance(initialBalance);
    setLatePayments(initialLate);
    setEnquiries(initialEnquiries);
    setTouched(true);
    setError(null);
    setStatus("loading");
    setRetryCount((count) => count + 1);
  }

  function handleRetry() {
    setStatus("loading");
    setError(null);
    setRetryCount((count) => count + 1);
  }

  const estimateState =
    status === "idle"
      ? "Move the sliders to see an estimate."
      : status === "loading"
        ? "Updating estimate…"
        : status === "error"
          ? ""
          : "Nothing here is saved.";

  return (
    <section className="card simulator" aria-labelledby="simulator-heading">
      <div className="sim-copy">
        <p className="eyebrow">What if?</p>
        <h2 id="simulator-heading">Simulator</h2>
        <p className="sim-intro">
          Change the sliders to see an <strong>estimate</strong> of how your score could move. Your
          report is not changed and nothing is saved.
        </p>
      </div>

      <div className="sim-controls">
        <div className="slider-field">
          <div className="slider-label-row">
            <label htmlFor={balanceId}>Card balance</label>
            <output htmlFor={balanceId} className="slider-value">
              {formatRupees(cardBalance)}
            </output>
          </div>
          <input
            id={balanceId}
            type="range"
            min={0}
            max={maxBalance}
            step={balanceStep}
            value={cardBalance}
            aria-valuetext={`${formatRupees(cardBalance)} of ${formatRupees(maxBalance)} limit`}
            onChange={(event) => {
              setCardBalance(Number(event.target.value));
              setTouched(true);
              setStatus("loading");
            }}
          />
          <div className="slider-scale" aria-hidden="true">
            <span>Rs 0</span>
            <span>Limit {formatRupees(maxBalance)}</span>
          </div>
        </div>

        <div className="slider-field">
          <div className="slider-label-row">
            <label htmlFor={lateId}>Late payments (last 24 months)</label>
            <output htmlFor={lateId} className="slider-value">
              {latePayments}
            </output>
          </div>
          <input
            id={lateId}
            type="range"
            min={0}
            max={6}
            step={1}
            value={latePayments}
            aria-valuetext={`${latePayments} late ${latePayments === 1 ? "payment" : "payments"}`}
            onChange={(event) => {
              setLatePayments(Number(event.target.value));
              setTouched(true);
              setStatus("loading");
            }}
          />
          <div className="slider-scale" aria-hidden="true">
            <span>0</span>
            <span>6</span>
          </div>
        </div>

        <div className="slider-field">
          <div className="slider-label-row">
            <label htmlFor={enquiriesId}>New credit enquiries (last 6 months)</label>
            <output htmlFor={enquiriesId} className="slider-value">
              {enquiries}
            </output>
          </div>
          <input
            id={enquiriesId}
            type="range"
            min={0}
            max={6}
            step={1}
            value={enquiries}
            aria-valuetext={`${enquiries} ${enquiries === 1 ? "enquiry" : "enquiries"}`}
            onChange={(event) => {
              setEnquiries(Number(event.target.value));
              setTouched(true);
              setStatus("loading");
            }}
          />
          <div className="slider-scale" aria-hidden="true">
            <span>0</span>
            <span>6</span>
          </div>
        </div>

        <div className="sim-actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={handleReset}
            disabled={isDefault && status !== "error"}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="sim-result" aria-live="polite" aria-atomic="true">
        <p className="sim-result-label">Estimate</p>
        {status === "error" ? (
          <div className="sim-error" role="alert">
            <p>{error ?? "Could not update the estimate."}</p>
            <button type="button" className="btn btn--small btn--secondary" onClick={handleRetry}>
              Retry
            </button>
          </div>
        ) : (
          <>
            <p className="sim-score">{estimate.score}</p>
            <p
              className={`sim-delta ${
                estimate.delta > 0
                  ? "sim-delta--up"
                  : estimate.delta < 0
                    ? "sim-delta--down"
                    : "sim-delta--flat"
              }`}
            >
              {formatSignedDelta(estimate.delta)}
              <span className="sim-delta-context"> vs your current score of {currentScore}</span>
            </p>
          </>
        )}
        {estimateState ? <p className="sim-status">{estimateState}</p> : null}
      </div>
    </section>
  );
}
