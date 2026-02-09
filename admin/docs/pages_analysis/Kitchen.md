# Kitchen (KDS) Page Analysis

## Purpose
The Kitchen page is a real-time Kitchen Display System (KDS) designed for back-of-house operations. It replaces traditional paper tickets with a dynamic, digital queue that helps chefs prioritize orders, track preparation times, and communicate order status to front-of-house staff instantly.

## Key Features
- **Real-time Preparation Queue**:
    - Orders are automatically sorted by entry time (FIFO - First In, First Out).
    - Visual **Urgency Indicators** based on target preparation times (e.g., turns red if overdue).
- **Kitchen Sectioning (The "Calibration" System)**:
    - Allows a single screen to be "calibrated" to a specific station (e.g., *Tandoor*, *Grill*, *Dessert*).
    - Filtering ensures chefs only see items they are responsible for, reducing noise.
- **Granular Fulfillment Control**:
    - **Item-level Ready**: Mark individual components of an order as ready (useful for long-cook vs. short-cook items).
    - **Section Finishing**: Mark all items belonging to the active section as ready in one click.
- **Production Summary Sidebar**:
    - A live "Consolidated View" that sums up every burger, kebab, or drink across all active orders.
    - Helps with batch cooking and ingredient prep.
- **Operational Logistics**:
    - **Audio Alerts**: Urgent sound cues for new orders entering the kitchen matrix.
    - **Auto-KOT Printing**: Automatic thermal printing of kitchen tickets upon order arrival.
    - **Ghosting Effect**: Ready orders remain visible for a short duration before being cleared, providing confirmation to the staff.
- **Smart Transitions**:
    - Orders move from `pending` (new) to `cooking` (started) to `ready` (finished).
    - Automatic **Inventory Deduction** occurs in the background when an order is fully completed.

## Functional Capabilities
- **Kitchen Workflow Tracking**: Monitoring how long each order takes to prepare.
- **Inter-Departmental Sync**: Marking an order as "Ready" in the kitchen instantly notifies the **Dispatch** and **Pickup** displays.
- **Keyboard-Driven Action**: Optimized for rugged kitchen environments where mouse use might be difficult; fully navigable via simple keyboard commands.

## Code Details (Admin Context)
- **Local Persistence**: Remembers its "Section" and "Printer" settings even after page reloads using `localStorage`.
- **Concurrency Handling**: Uses `processedIds` and `Set` logic to ensure new order side-effects (sound/print) only fire once per order.
- **Performance**: High-efficiency `onSnapshot` combined with `useMemo` for real-time item aggregation.
