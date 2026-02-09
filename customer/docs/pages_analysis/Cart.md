# Transaction Staging & Cart Page Analysis

## Purpose
The Cart page acts as the "Pre-Flight" review center for the customer. Its primary role is to aggregate selected items, allow for final quantity adjustments, and provide a space for global order instructions. It serves as the final review gate before the financial commitment of the Checkout phase.

## Key Features
- **Context-Aware Headers**:
    - **Venue Signaling**: If the user arrived via a QR code, the page displays a high-visibility badge (e.g., "Dine-in: Table 5" or "Self-Service Kiosk"). This provides instant reassurance that the system has correctly identified their physical location within the restaurant.
- **Granular Item Management**:
    - **Itemized Control**: Delegates detailed management (modifying quantities, removal) to the `CartItem` component, ensuring the main layout remains clean and readable.
- **Operational Directives**:
    - **Kitchen Intelligence**: A dedicated "Kitchen Instructions" field that allows customers to communicate directly with the chefs (e.g., "extra spicy", "allergic to nuts"). These notes are persistently synced to the `useCartStore` and eventually appear on the Kitchen Display System (KDS).
- **Embedded Upsell Strategy**:
    - **Smart Deal Discovery**: Includes a `SuggestedDeals` module that analyzes the current cart and suggests high-value bundles or missing items that could complete a deal (targeted the "Near-Miss" psychology).
- **Financial Preview**:
    - **Order Summary Integration**: Provides a real-time sidebar/footer breakdown of subtotal, potential taxes, and fees via the `OrderSummary` component, ensuring no "sticker shock" during checkout.

## Functional Capabilities
- **Transaction Validation**: Confirming the exact configuration of dishes before order placement.
- **Venue Personalization**: Retaining the Table/Kiosk context initialized during the Menu phase.
- **Quantity Calibration**: Allowing users to scale their order for groups or personal appetite.

## Code Details (Customer Context)
- **Centralized State Binding**: Deeply integrated with `useCartStore`, which acts as the single source of truth for items and instructions across sessions.
- **Empty State UX**: Implements a strong-contrast "Empty Cart" view with a call-to-action to "Browse Menu," preventing a dead-end user experience.
- **Responsive Layout**: Uses a 12-column grid system (`lg:col-span-8` / `lg:col-span-4`) that shifts from a vertical list on mobile to a side-by-side dashboard layout on desktop.
- **Motion Design**: Uses `animate-bounce` for context badges and ambient background blur effects to maintain a "living" interface feel.
