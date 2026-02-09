# Product Customization & Details Page Analysis

## Purpose
The Product Details page is the granular customization engine for the customer website. It serves as the bridge between a general craving and a specific, finalized order item. It allows customers to deep-dive into the specifics of a dish, choose variants, specify cooking preferences, and understand exactly what ingredients or bundle items are included, all while facilitating a seamless "Add-to-Cart" conversion.

## Key Features
- **Intelligent Item Resolution**:
    - **Unified Data Fetching**: Intelligently resolves the current item from either the `products` list or the `deals` list based on the URL slug. It treats both standalone items and bundle deals with the same detailed interface while adapting features accordingly.
- **Advanced Customization Array**:
    - **Variant Matrix**: Supports multi-option selectors for sizes or types (e.g., Large vs. Small), each with independent real-time pricing and stock status.
    - **Instruction Injection**: Allows customers to select "Cooking Preferences" (e.g., Medium, Well-done), which are then passed as structured notes to the kitchen.
    - **Ingredient Disclosure**: Transparently lists ingredients for standalone items to assist with dietary preferences.
- **Deal/Bundle Visualization**:
    - **Included Breakdown**: For master deals, it provides a high-fidelity breakdown of every item included in the bundle, including variant labels and "Free Bonus" indicators, justifying the bundle price.
- **Dynamic Transaction Guards**:
    - **Multi-State Availability**: Simultaneously checks global shop status, individual item stock (`isAvailable`), deal activity (`isActive`), and venue-specific gates (Table/Kiosk status).
    - **Interactive Visual Feedback**: The "Add to Order" button dynamically updates its label and state based on these constraints (e.g., "Store Closed", "Out of Stock", "Table OFF").
- **Personalization & Retention**:
    - **Wishlist Integration**: One-touch "Favorite" toggle that syncs with the user's profile Firestore document.
    - **Cross-Sell Engine**: A "Perfect Pairings" algorithm that recommends complementary items from the same category to increase order diversity.

## Functional Capabilities
- **Item Customization**: Finalizing the "Structure" of the order item before it enters the cart.
- **Price Transparency**: Real-time calculation of total price based on selected variants and bundle savings.
- **Conversion UX**: High-impact "Added to Cart!" feedback loop with success animations and shimmer effects.

## Code Details (Customer Context)
- **Slug-to-Object Mapping**: Implements a robust `useEffect` that normalizes product titles into URL slugs (e.g., "Beef Burger" -> `beef-burger`) for identification.
- **State Machine UI**: Manages complex loading, error, and "Not Found" (SearchX) states to maintain a professional fallback experience.
- **Image Optimization**: Utilizes the `OptimizedImage` component with grayscale overlays for out-of-stock items, maintaining visual quality while signaling unavailability.
- **Cart-State Handshake**: Packages complex configurations (item + variant + quantity + notes) into a single call to `addItem` in the global `useCartStore`.
