# Sales Analytics Page Analysis

## Purpose
The Sales Analytics page is the "Eye" of the restaurant's business strategy. It transforms raw transaction data into actionable intelligence. By aggregating real-time order streams with historical "Vault" snapshots, it provides a 360-degree view of financial health, operational efficiency, and product popularity, enabling owners to make data-backed decisions on pricing, menu additions, and fulfillment strategy.

## Key Features
- **Temporal Insight Engine**:
    - Supports six distinct time ranges, from "Last 24 Hours" (hourly granular) up to "All Time" (monthly/yearly trends).
    - **Hybrid Data Fetching**: Today's data flows live from `orders`; historical data is optimized via `analytics_vault` for light-speed reporting.
- **Vital KPI Scorecards**:
    - **Profitability Guard**: Beyond just revenue, it meticulously calculates "Estimated Profit" by cross-referencing sales against individual ingredient/product cost prices.
    - **Success Metrics**: Tracks "Order Success Rate" to identify potential friction in the fulfillment pipeline.
- **Revenue Momentum Charts**:
    - Dual-axis visualizations that overlay **Revenue** (monetary yield) against **Volume** (order count), helping identify period peaks and dips in demand.
- **Categorical Saturation Analysis**:
    - Visualizes which menu sectors (e.g., *Desserts* vs. *Mains*) are driving the portfolio. It highlights the "Dominant Class" to guide inventory and marketing focus.
- **Asset Performance Portfolio**:
    - A rigorous leader-board of products. It ranks items not just by popularity (units sold) but by "Total Yield" and "Net Profitability," identifying "hidden stars" (high profit, low volume) and "workhorses" (low profit, high volume).
- **Financial Channel Distribution**:
    - Monitors the mix of payment methods (Cash, Card, Ledger) to help manage liquid cash flow and reconciliation with bank statements.

## Functional Capabilities
- **Growth Tracking**: Comparing current performance against historical benchmarks.
- **Menu Engineering**: Identifying underperforming products to either improve recipes or remove from the catalog.
- **Logistics Calibration**: Understanding peak demand times via hourly charts to optimize staff shifts.

## Code Details (Admin Context)
- **Data Optimization**: Uses `analytics_vault` snapshots to avoid massive, expensive Firestore reads for historical ranges.
- **Precision Calculation**: Implements complex `useMemo` hooks to process thousands of transactions into curated insights without UI lag.
- **Modern Aesthetics**: Uses custom-designed bar charts and stat cards with glassmorphism and animated entry effects for a premium feel.
