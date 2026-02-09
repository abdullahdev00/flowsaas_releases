# Digital Menu & Discovery Page Analysis

## Purpose
The Menu page is the core transactional hub for the customer website. It is designed for high-speed discovery, allowing customers to browse the entire catalog, filter through categories, search for specific cravings, and initialize their ordering journey. It is also the destination for QR-code-based orders (Table and Kiosk), enabling a seamless "Scan-to-Order" experience.

## Key Features
- **Intelligent QR Orchestration**:
    - **Physical Mapping**: Detects and decodes Base64 tokens from the URL (`?t=` for tables, `?kiosk=` for kiosks).
    - **Context Injection**: Automatically sets the table number and order type in the `useCartStore`, ensuring the kitchen knows exactly where to serve the food without customer manual input.
- **Multidimensional Discovery**:
    - **Integrated Search**: Real-time filtering across products, descriptions, and category labels.
    - **Category Navigation**: A fluid filter bar that allows deep-linking into specific sections (e.g., Starters, Main Course, Deals).
- **Master Deals Integration**:
    - Elevates bundled offers and promotions to a dedicated high-visibility section at the top of the menu, encouraging higher total cart values.
- **Dynamic Inventory Guard**:
    - **Availability Feedback**: Visually disables items that are marked as "Unavailable" in the Admin app.
    - **Operational Gate**: Checks global `shopStatus` and `isOpen` settings to prevent adding items if the restaurant is closed.
- **Variant & Customization Support**:
    - Passes complex variant data (sizes, add-ons) to the `MenuItemCard`, enabling precise ordering for items with multiple options.

## Functional Capabilities
- **Search & Filter**: Reducing the friction of finding specific dishes in a large menu.
- **Table/Kiosk Initialization**: Automating the venue-specific ordering context via QR codes.
- **Real-time Synchronization**: Reflecting prices and availability changes pushed from the POS system instantly.

## Code Details (Customer Context)
- **High-Performance Filtering**: Uses `useMemo` for search operations to ensure a lag-free UI even with hundreds of items.
- **State Management Integration**: Syncs with `useCartStore` for persistent cart operations and `useSettingsStore` for operational gates.
- **Resilient UI States**: Implements a `MenuSkeleton` for initial loading and a `MenuEmptyState` with a "reset" action to ensure the user never feels "stuck."
- **Visual Polish**: Utilizes `SectionHeader` for consistent branding and `animate-in` transitions to create a premium, fluid motion as categories load.
