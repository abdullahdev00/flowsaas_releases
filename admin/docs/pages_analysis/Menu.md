# Menu Page Analysis

## Purpose
The Menu page is the catalog management system for the restaurant. It allows administrators to define the "Soul" of the business—what food is served, how much it costs, and how it connects to the underlying inventory. It is designed to bridge the gap between marketing (images/descriptions) and operations (stock/recipes).

## Key Features
- **Product Lifecycle Management**:
    - **Rich Cataloging**: Supports high-resolution images, multi-language descriptions, and nested product categories.
    - **Variant Engine**: Handles items with multiple options (e.g., Large/Small, Spicy/Mild) each with unique prices and inventory triggers.
- **Hierarchical Category System**:
    - Dynamic category creation with custom drag-and-drop or index-based ordering.
    - Intelligent deletion: Deleting a category automatically moves orphaned products to an "Uncategorized" safety bucket.
- **Advanced Inventory Bridging**:
    - **Fulfillment Modes**: Configure if an item is tracked via direct stock (e.g., Cold Drinks), recipes (e.g., Burgers needing Buns/Patties), or "Ready" batches (e.g., Samosas pre-made in morning).
    - **Real-time Stock Pulse**: Item cards show live stock levels based on the `inventory` collection.
- **Status & Availability Control**:
    - Instant "Kill Switch" to mark items as unavailable/sold-out across all customer interfaces.
    - Soft-delete and archive functionality.
- **Analytics Center**:
    - A specialized view mode that visualizes menu diversity and cross-references product prices against ingredient costs (Profitability mapping).

## Functional Capabilities
- **Operational Agility**: Reacting instantly to ingredient shortages by marking items as unavailable.
- **Marketing Control**: Updating prices and descriptions for seasonal promotions.
- **Strategic Planning**: Using the Menu Analytics to identify which categories are bloated or underperforming.

## Code Details (Admin Context)
- **Data Architecture**: Manages multiple related collections (`products`, `categories`, `inventory`).
- **Safety**: Uses a "Universal Confirmation Modal" for all destructive or status-changing actions.
- **UX**: Employs skeletons during initial load and optimistic UI for status toggles.
