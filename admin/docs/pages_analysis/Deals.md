# Deals & Offers Page Analysis

## Purpose
The Deals & Offers page is a marketing engine designed to increase sales volume through product bundling. It enables administrators to create attractive "Combo Meals" or "Family Packs" that offer customers better value while increasing the restaurant's average order value (AOV).

## Key Features
- **Sophisticated Bundle Engine**:
    - **Multi-Product Composition**: Combos can be built using any number of products from the menu.
    - **Granular Item Settings**: Specify exact quantities for each item in the deal (e.g., 2 Burgers + 1 Large Fries).
    - **Incentive Logic**: Ability to explicitly mark items as "Free" within a deal to highlight promotional value.
- **Discount & Savings Visualization**:
    - **Auto-Aggregated Original Price**: The system automatically calculates what the items would cost if bought separately.
    - **Promotional Pricing**: Customizable "Deal Price" that overrides the standard pricing, creating a clear "Value Proposition" for the customer.
- **Flash-Sale Ready Activation**:
    - Centralized `isActive` toggle to launch or expire deals instantly across all platforms.
    - Ideal for managing recurring promotions (e.g., "Weekend Special").
- **Visual Marketing**:
    - Specialized deal banners and descriptions to differentiate bundles from standard menu items.
    - Dedicated "Deal Cards" that emphasize the variety and total item count inside the bundle.

## Functional Capabilities
- **AOV Optimization**: Encouraging customers to spend more by offering bundled savings.
- **Inventory Clearing**: Bundling slow-moving items with popular ones to maintain fresh stock cycles.
- **Seasonal Campaigns**: Rapidly deploying holiday-themed packs without modifying base product prices.

## Code Details (Admin Context)
- **Data Structure**: Deals are stored as a separate collection (`deals`) with references to product IDs, ensuring that changes to base product names don't break the deal titles.
- **Real-time Stream**: Implements `onSnapshot` for instantaneous updates to promotional content.
- **Security & Integrity**: Uses a confirmation layer for all status changes to prevent accidental deactivation of high-traffic offers.
