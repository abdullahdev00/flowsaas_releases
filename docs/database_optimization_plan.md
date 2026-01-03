# Database Optimization & Analytics Vault Plan

## 1. Overview
The goal is to maintain a high-performance system by periodically cleaning up old raw order data while preserving 100% accurate analytics. This is achieved through a "Snapshotted Analytics" architecture.

## 2. Architecture: `analytics_vault`
A new collection will be created to store pre-aggregated data for every single day.

### Data Schema (`analytics_vault/{YYYY-MM-DD}`)
*   **`metadata`**: 
    *   `date`: ISO Date
    *   `isVerified`: Boolean (Matches raw data sum)
    *   `lastUpdated`: ServerTimestamp
*   **`totals`**:
    *   `revenue`: Total sales
    *   `orderCount`: Total number of orders
    *   `netAmount`: Revenue - (Tax + Delivery + Packaging)
    *   `tax`: Total tax collected
    *   `delivery`: Total delivery charges
    *   `packaging`: Total packaging charges
*   **`breakdowns`**:
    *   `status`: `{ completed: N, cancelled: N, returned: N, pending: N }`
    *   `payment`: `{ cash: N, online: N, card: N }`
    *   `method`: `{ dine_in: N, pickup: N, delivery: N }`
*   **`insights`**:
    *   `items`: `{ [productId]: { name: string, qty: number, revenue: number } }`
    *   `categories`: `{ [categoryId]: revenue }`

## 3. Implementation Workflow

### Phase 1: Aggregation Engine
1.  **Real-time Updates**: Modify the order completion logic to increment the current day's snapshot in `analytics_vault`.
2.  **Backfill Script**: A one-time script to iterate through all existing historical orders and generate snapshots for previous months.

### Phase 2: Analytics UI Upgrade
1.  Current implementation reads thousands of orders.
2.  New implementation will:
    *   Read **Raw Orders** for the *Current Day* only.
    *   Read **Snapshots** for any historical period (Yesterday, Last Month, Last Year).
    *   Result: Instant loading of 10-year charts.

### Phase 3: Data Retention Manager (Admin UI)
A new settings page to manage the database health:
1.  **Retention Policy**: Set auto-delete threshold (e.g., 30 days).
2.  **Sync Status**: Show if snapshots match raw data.
3.  **Manual Purge**: A "Double-Confirmation" button to delete old orders after verification.
4.  **Backup**: Option to export JSON/CSV of raw orders before deletion.

## 4. Safety Measures
*   **Verification**: No data will be deleted unless the Snapshot Sum == Raw Order Sum.
*   **Audit Trail**: Maintain a log of who deleted what and when.
*   **Customer Lifetime Value**: Ensure `totalOrders` and `totalSpend` in the `users` collection are updated *before* the raw orders are removed.
