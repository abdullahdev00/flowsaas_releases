# User Account & CRM Profile Page Analysis

## Purpose
The Profile page is the personalized command center for the customer. It serves as a unified hub for identity management, tracking active order cycles, managing physical delivery locations, and maintaining financial transparency via the ledger system. It is designed to foster repeat business by reducing friction in future orders through data persistence.

## Key Features
- **Modular Profile Architecture**:
    - Uses a `ProfileSection` wrapper that implements an accordion-style/expandable logic, allowing the user to focus on specific tasks (e.g., updating an address) without being overwhelmed by the entire data set.
- **Identity & Contact Hub**:
    - **PersonalInfo Module**: Allows for real-time updates to display names and regional-normalized phone/WhatsApp numbers, synchronizing directly with the Firestore user document.
- **Logistics Persistence**:
    - **SavedAddresses Module**: Stores multiple geographic coordinates and text-based directions, which are then injected as quick-select options during the Checkout phase.
- **Real-Time Order Tracking**:
    - **ActiveOrders Module**: Provides a live view of the customer's current order status (Preparing, Ready, Dispatched), bridging the gap between digital payment and physical delivery.
- **Financial "Khata" Transparency**:
    - **LedgerInfo Module**: Dynamically appears only for users with `isLedgerEnabled`. It provides a breakdown of credit balances, past payments, and total outstanding debt, essential for high-trust B2B or VIP relationships.
- **Engagement & Favorites**:
    - **FavoriteProducts Module**: Displays a curated list of items the user has explicitly flagged. This section facilitates "Fast-Ordering" of preferred dishes.

## Functional Capabilities
- **Self-Service Management**: Empowering users to update their own credentials and delivery details without support intervention.
- **Live Transactional Visibility**: Providing a window into the POS/Kitchen status of active orders.
- **Financial Accountability**: Offering users a clear view of their ledger relationship with the restaurant.

## Code Details (Customer Context)
- **State-Driven Display**: Uses the `useUserProfileStore` to reactively update the UI when profile metadata changes in the background.
- **Conditional Capability Rendering**: Intelligently toggles entire features (like the Ledger section) based on server-side flags in the user's document, ensuring a tailored experience.
- **Interactive Component Pattern**: The page acts as a layout orchestration for specialized components found in `src/components/modules/profile/`, maintaining high code reusability and isolation.
- **Optimized Visibility Logic**: Passes an `isVisible` prop to complex sub-modules (like ActiveOrders and LedgerInfo) to prevent redundant data fetching or processing when a section is collapsed.
