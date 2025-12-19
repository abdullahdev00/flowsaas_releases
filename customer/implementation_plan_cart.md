# Implementation Plan: Cart Page & Updates

## 1. Goal
Create a dedicated `Cart` page matching the provided design and replace the "Order Online" button in the Navbar with a "Cart" button.

## 2. Navigation Updates
1.  **`Navbar.tsx`**:
    *   Replace the "Order Online" button with a specialized "Cart" button.
    *   The Cart button links to `/cart`.

## 3. Cart Page Architecture (`src/pages/Cart.tsx`)
We will reuse the `Layout` component and build specific sections.
1.  **Header Section**:
    *   Breadcrumbs (Home > Cart).
    *   Title: "Your Selection".
2.  **Main Grid Layout**:
    *   **Left Column (Items)**:
        *   Header row (Item Details, Quantity, Price).
        *   List of `CartItem` components.
        *   "Special Instructions" textarea.
    *   **Right Column (Summary)**:
        *   `OrderSummary` component (Subtotal, Tax, Total, Promo Code input).
        *   "Proceed to Checkout" high-emphasis button.
        *   "You might also like" suggested item box.

## 4. Components Breakdown
*   **New Modules** (`src/components/modules/cart/`):
    *   `CartItem.tsx`: Displays image, title, options, quantity controls, and delete button.
    *   `OrderSummary.tsx`: Handles the calculation display and checkout button.
    *   `SuggestedItem.tsx`: Small card for text-based upselling (found at bottom of summary in simplified design, or separate). *Note: Design shows "You might also like" as a box.*

## 5. Execution Steps
1.  **Navbar**: Update "Order Online" to "Cart" button.
2.  **Components**: Build `CartItem`, `OrderSummary`, and other atomic parts.
3.  **Page**: Compose `src/pages/Cart.tsx`.
4.  **Routing**: Add `/cart` route to `App.tsx`.
