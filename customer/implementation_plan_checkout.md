# Implementation Plan: Checkout Page & Navbar Fixes

## 1. Goal
Create a dedicated `Checkout` page based on the provided "Premium" design, reusing the existing `Navbar` and `Footer`. Also, fix the mobile menu responsiveness in the `Navbar` and optimize the Cart button for mobile.

## 2. Navbar Updates (`src/components/layout/Navbar.tsx`)
1.  **Mobile Cart Button**:
    *   On mobile (`md:hidden`), show only the icon + count badge.
    *   On desktop (`md:flex`), show full "Cart (3)" text.
2.  **Mobile Menu Fix**:
    *   The user reported the mobile menu is "fixed" or always visible/broken.
    *   Review `isMobileMenuOpen` logic. Ensure the menu conditional rendering is correct and z-index/positioning is absolute, not pushing content down or staying stuck.

## 3. Checkout Page Architecture (`src/pages/Checkout.tsx`)
We will reuse the `Layout` component (which includes Navbar+Footer) and implement the 2-column "Premium" look.

1.  **Header Section**:
    *   "Checkout" Title with gold gradient.
    *   Progress bar (Cart > Details > Confirm).
2.  **Left Column (Input Forms)**:
    *   **Delivery Method**: Radio toggle (Delivery vs Pickup) + Time estimation card.
    *   **Contact Details**: Grid of inputs (Name, Email, Address, Instructions).
    *   **Payment**: Payment method selectors (Card, PayPal, Counter) + Card Input Form.
3.  **Right Column (Summary & Action)**:
    *   Sticky "Order Summary" card.
    *   List of items (mini version with quantity edit).
    *   Tip Selector (10%, 15%, 20%, Other).
    *   Promo Code Input.
    *   Cost Breakdown (Subtotal, Delivery, Tax, Tip, Total).
    *   "Place Order" button.

## 4. Components Breakdown
*   **New Modules** (`src/components/modules/checkout/`):
    *   `CheckoutForm.tsx`: Contains Delivery, Contact, and Payment sections.
    *   `CheckoutSummary.tsx`: The sticky right sidebar with item list and calculations.
    *   `ProgressBar.tsx`: The top "Cart > Details > Confirm" indicator.

## 5. Execution Steps
1.  **Navbar**: Fix the mobile menu bug and responsive cart button immediately.
2.  **Components**: Build `CheckoutForm`, `CheckoutSummary`, `ProgressBar`.
3.  **Page**: Compose `src/pages/Checkout.tsx` using `Layout`.
4.  **Routing**: Add `/checkout` route to `App.tsx`.
