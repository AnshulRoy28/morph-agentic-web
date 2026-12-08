# Ledgerly baseline (before Morph)

Physical clicks to finish each demo task with classic navigation, starting on the Dashboard. Measured 2026-12-08 with `?clicks=1` (the counter counts clicks on links, buttons, tabs and inputs; a dropdown choice counts 2, open + pick).

| # | Task | Shortest path | Clicks | Pages visited |
|---|---|---|---|---|
| 1 | "Show my expenses this month vs last month and let me download the report." | Reports → compare-month dropdown → December · "against" dropdown → November · export-period dropdown → December · Download | **8** | 2 |
| 2 | "What GST do I owe this quarter and which invoices are unpaid?" | Tax / GST (current quarter is the default; read net payable) → Invoices → Unpaid tab | **3** | 3 |
| 3 | "I'm over budget on travel — show me where." | Settings (budgets live there; see Travel over) → Expenses → Category dropdown → Travel | **4** | 3 |

Total: **15 clicks across 8 page views**, and the user has to know where each feature lives (budgets under Settings, the month comparison under Reports).

Notes
- Reports defaults to the two most recent *complete* months, as accounting reports usually do, so "this month vs last month" needs both selectors changed.
- Counts are the minimum for someone who already knows the site; a first-time user also searches the nav.
- After Step 5, record the same tasks done through the assistant here for comparison.
