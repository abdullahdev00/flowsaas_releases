# Promo & Coupons Page Analysis

## Purpose
The Promo & Coupons page serves as the marketing engine for the restaurant. It is designed to manage the lifecycle of discounts and promotional codes, empowering the business to run targeted sales campaigns, loyalty rewards, and "Buy One Get One" (BOGO) offers. This module directly influences customer acquisition costs and sales velocity through strategic discounting and reward structures.

## Key Features
- **Hybrid Reward Architecture**:
    - Support for three primary promotion types: **Percentage-based**, **Fixed Amount**, and **Free Item/GIFT Rewards**.
    - **Variant-Aware Rewards**: For Free Item offers, the system supports specific variant selection (e.g., ensuring a "Free Item" coupon only grants a "Small Soda" rather than a "Large Platter").
- **Financial Thresholds & Guardrails**:
    - **Minimum Order Requirement**: Prevents promo abuse by enforcing a spending floor before a code becomes valid.
    - **Usage Quotas**: Sets hard limits on total campaign redemptions (e.g., "First 100 Customers") to preserve profit margins.
- **Campaign State Management**:
    - **Dynamic Toggling**: Instant "Live/Paused" switches that update all customer-facing interfaces in real-time.
    - **Recycling Logic (Restart)**: Allows administrators to reset the redemption counter to zero, effectively re-launching a successful campaign code without re-creating the configuration.
- **Real-Time Visibility**:
    - Visual indicators for redemption progress (Redeemed vs. Limit) and campaign health (Active vs. Offline).
- **Search & Discoverability**:
    - Real-time search optimized for rapid code lookup, allowing staff to manage dozens of overlapping seasonal offers.

## Functional Capabilities
- **BOGO Strategy Implementation**: Using the `free_item` type to bundle products.
- **Profit Margin Protection**: Managing the `usageLimit` and `minOrderAmount` to ensure promotions are ROI-positive.
- **Campaign Cleanup**: Permantely deleting obsolete or expired promo codes to maintain a clean promotional catalog.

## Code Details (Admin Context)
- **Complex Form Hub**: Utilizes a sophisticated `CouponModal` that dynamically switches its UI based on the selected `type` (e.g., showing a product picker for "Free Items" vs. a currency input for "Fixed Discounts").
- **Type-Safe Reward Logic**: Implements a robust `Coupon` interface that handles optional dependencies like `freeItems` and `variantId` while maintaining strict TypeScript validation.
- **Firestore Integration**: Uses `onSnapshot` for real-time campaign tracking, allowing the admin dashboard to reflect redemptions as they happen in the Customer App.
- **Security Confirmation**: Integrates the `ConfirmationModal` for all destructive or status-changing operations to prevent accidental campaign deactivation during high-traffic hours.
