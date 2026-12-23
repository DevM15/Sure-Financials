// Types shared by the Express API and the React client.

export type FactorId = "payments" | "utilisation" | "age" | "mix" | "enquiries";
export type FactorStatus = "good" | "okay" | "needs_attention";
export type ScoreBand = "Poor" | "Needs work" | "Fair" | "Good";
export type ActionId = "pay-down" | "pause-credit" | "on-time" | "keep-old";
export type Effort = "low" | "medium";

export interface CreditReport {
  latePayments24m: number;
  cardLimit: number;
  cardBalance: number;
  avgAgeMonths: number;
  hasSecured: boolean;
  hasUnsecured: boolean;
  enquiries6m: number;
}

export interface ScoreFactor {
  id: FactorId;
  label: string;
  status: FactorStatus;
  subscore: number;
  weight: number;
  reason: string;
}

export interface ScoreResult {
  score: number;
  band: ScoreBand;
  factors: ScoreFactor[];
}

export interface ActionItem {
  id: ActionId;
  title: string;
  description: string;
  /** Estimated points gained, or null when no estimate is given. */
  estimatedGain: number | null;
  effort: Effort;
  done: boolean;
}

export interface DemoUser {
  id: number;
  name: string;
  description: string;
}

export interface HistoryPoint {
  /** Calendar month in YYYY-MM form. */
  month: string;
  score: number;
}

export interface SimulatorDefaults {
  cardLimit: number;
  cardBalance: number;
  latePayments: number;
  enquiries: number;
}

export interface DashboardResponse {
  user: DemoUser;
  score: number;
  band: ScoreBand;
  factors: ScoreFactor[];
  history: HistoryPoint[];
  actions: ActionItem[];
  /** Starting values for the simulator sliders; not part of the formal dashboard spec. */
  simulator: SimulatorDefaults;
}

export interface SimulateRequest {
  cardBalance?: number;
  latePayments?: number;
  enquiries?: number;
}

export interface SimulateResponse {
  score: number;
  delta: number;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
}
