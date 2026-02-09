# 📋 Plan: Waiter-Pilot Execution Flow (Waiter-to-Server)

## 1. Executive Summary
The goal is to bridge the gap between order taking and order serving. In a Dine-In environment, the Waiter (Order Taker) is often the same person responsible for serving the food. Instead of requiring a Dispatcher, the Waiter should be able to track when their assigned orders are "Ready" from the kitchen and mark them as "Served" directly from the Order Taker interface.

---

## 2. Core Logic: The "Ready to Serve" Cycle
1. **Order Creation**: Waiter creates a Dine-In order. The system saves their `uid` in `processedBy`.
2. **Kitchen Processing**: Chef sees the order in KDS and marks it as **"Ready"**.
3. **Waiter Notification**: The `ActiveOrdersModal` on the Waiter's station detects the "Ready" status.
4. **Visual Alert**: The order card in the modal glows/blinks to catch the waiter's attention.
5. **Quick Action**: A "SERVE" button appears, allowing the Waiter to complete the order with one click.

---

## 3. UI/UX Enhancements (ActiveOrdersModal)

### A. High-Priority Highlighting
- **Visual State**: Orders with `status === 'ready'` should have a pulse animation or a distinct background color (e.g., subtle green/gold glow).
- **Sorting**: "Ready" orders should stay at the top of the list, regardless of time, to ensure they are served hot.

### B. Smart Action Buttons
- Instead of just "Edit", the primary button should transform into a **"SERVE"** button when the status is "Ready".
- **Color Coding**: 
  - `pending/cooking`: Grey/Standard "Edit"
  - `ready`: Bright Green "SERVE"

---

## 4. Technical Implementation Details

### Firestore Queries
- The `OrderTaker.tsx` listener already fetches active orders. We just need to ensure it listens for status changes in real-time.

### Component Logic (`ActiveOrdersModal.tsx`)
- Add a check for `order.status === 'ready'`.
- Implement a `handleServe(orderId)` function that updates status to `completed` and adds a timeline entry: `"Order served by [Staff Name]"`.

### Table Status Integration
- When marked as "Served", the Table should stay "Occupied" (since the customer is still eating). The table should only become "Available" once the payment is settled via the Orders/Admin page.

---

## 5. Potential Phase 2 Features
- **Sound Alerts**: A subtle chime when an order assigned to the current staff member moves to "Ready".
- **Waiter Dashboard**: A small counter on the header showing "Orders Ready: 3".

---

**Status:** Proposed / To Be Implemented
**Date:** February 9, 2026
