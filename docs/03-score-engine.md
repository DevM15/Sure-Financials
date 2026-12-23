# Score engine (pure functions, no I/O)

score = round(300 + 600 * (0.35P + 0.30U + 0.15A + 0.10M + 0.10E))

- P (payments): max(0, 1 - 0.25 * latePayments24m)
- U (utilisation r = balance/limit): r<=0.10: 1; <=0.30: 0.9; <=0.50: 0.65; <=0.75: 0.35; else 0.1. limit 0: 0.5
- A (age): min(1, avgAgeMonths/84)
- M (mix): secured and unsecured: 1; one type: 0.6; none: 0.3
- E (enquiries 6m): 0:1; 1:0.85; 2:0.65; 3:0.4; 4+:0.2

Bands: <550 Poor; 550-649 Needs work; 650-749 Fair; 750+ Good.
Factor status: subscore >=0.85 good; >=0.6 okay; else needs attention.
Weights are our own assumption. Say so in the UI and README.

## Seed profiles
| Name | late | limit | balance | age | secured | unsecured | enquiries | score |
|---|---|---|---|---|---|---|---|---|
| Asha, high card use | 1 | 100000 | 68000 | 60 | no | yes | 1 | 672 |
| Ravi, missed payments | 3 | 50000 | 20000 | 36 | yes | yes | 3 | 592 |
| Meera, short history | 0 | 40000 | 6000 | 8 | no | yes | 2 | 756 |

History: 6 months, gently varying, last value equals the computed score.

## Recommendations
Gain = score(with change) - score(now). Show only gain > 0 for the first three, sorted by gain, then lower effort.
1. pay-down: if r > 0.30, "Pay Rs X to bring card use to 30%", X = balance - floor(0.3*limit). Effort medium.
2. pause-credit: if enquiries > 0, "Avoid new credit applications for 6 months", set enquiries 0. Effort low.
3. on-time: if late > 0, "Pay every bill on time; turn on autopay", gain = effect of one late payment dropping off. Say it takes months. Effort low.
4. keep-old: always, "Keep your oldest account open", no point estimate. List last.
Never advise taking a new loan to improve credit mix.

## Required tests
The three seed scores; Asha with balance 30000 gives 771; every boundary of U and E; limit 0; score stays within 300-900.
