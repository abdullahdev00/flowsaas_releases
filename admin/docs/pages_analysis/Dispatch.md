# Dispatch Page Analysis

## Purpose
The Dispatch page is the logistics and financial nerve center for order fulfillment. It bridge the gap between the kitchen and the customer, managing the handoff of prepared food to riders or servers and ensuring that all cash collected "on the road" is accurately tracked and settled.

## Key Features
- **Centralized Queue Management**:
    - Monitors all orders in `ready` (ready to go) and `out_for_delivery` (in transit) statuses.
    - Real-time synchronization with the Kitchen (KDS) and Customer displays.
- **Rider Logistics & Claiming System**:
    - **Smart Claiming**: Riders can view and claim available orders directly from their mobile devices.
    - **Locking Mechanism**: Uses database transactions to prevent race conditions (two riders claiming the same order at once).
    - **Active Capacity Limits**: Prevents riders from taking more than a set number of orders (e.g., 3) to ensure food quality and speed.
- **Rider Ledger & Cash Transit**:
    - A specialized accounting view that tracks how much "Cash-on-Delivery" each rider is currently carrying.
    - **Handover Protocol**: A formal process for riders to deposit collected cash with an admin, which automatically updates both digital wallets.
- **Flexible Fulfillment Modes**:
    - **Delivery**: Assignments, timers, and rider tracking.
    - **Dine-In Serving**: A checklist view to mark items as "Served" at the table, with automatic order completion once all items are at the customer's table.
- **Audio & Visual Intelligence**:
    - Targeted sound notifications based on whether the staff member has permission to handle the order.
    - Visual indicators of elapsed time and assignment status.

## Functional Capabilities
- **Operational Auditing**: Detailed tracking of who dispatched an order, who delivered it, and at what time.
- **Financial Integrity**: Safeguards against cash loss by maintaining a real-time balance of "Transit Cash" per staff member.
- **Unified Communication**: Updates made here reflect immediately on the **Customer App** (e.g., "Your order is out for delivery").

## Code Details (Admin Context)
- **State Complexity**: Manages both a live Queue and a separate Accounting Ledger within one page.
- **Robustness**: Implements `runTransaction` for critical state changes (claiming orders).
- **Global Integration**: Deeply connected to the **Staff Wallet** system and the `analytics_vault`.
