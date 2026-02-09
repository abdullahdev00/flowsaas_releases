# TV Display Logic Page Analysis

## Purpose
The TV Display Logic page is the orchestration engine for customer-facing order status screens. It allows the restaurant to bridge the gap between back-of-house operations and front-of-house transparency. By configuring multiple hardware profiles, the business can deploy tailored status boards (e.g., "Waitlist TV" vs. "Main Pickup Screen") that dynamically filter and present real-time order states to waiting customers and riders.

## Key Features
- **Multi-Hardware Profiling**:
    - Supports the creation of multiple independent screen configurations, each accessible via a unique external URL for rapid deployment on Smart TVs or tablets.
- **Modular Column Architecture**:
    - **Dynamic Filtering**: Each column (up to 4) can be programmed with specific logic, such as filtering for only "Dine-in" orders in a "Cooking" state or only "Delivery" orders that are "Ready."
    - **Thematic Branding**: Granular color selectors for Background and Foreground colors, allowing for high-contrast "Call-to-Action" columns (e.g., a bright gold column for ready orders).
- **Spatial Grid Management**:
    - **Internal Scaling**: Administrators can set the number of grid columns (1-6) and font sizes (30px-300px) per display column to ensure legibility in various physical environments (e.g., a large hall vs. a small counter).
- **Integrated Feedback Loop**:
    - **Audio Orchestration**: Global toggle for "Ready Beep" notifications, providing a sonic cue to customers when their order ID transitions to the "Ready" column.
    - **Privacy Guard**: Logic to toggle between full Order ID visibility or masked versions to protect customer data in public areas.
- **Smart Preview System**: 
    - A high-fidelity "Live Preview" aspect-ratio card that simulates the actual TV output, including grid constraints and color themes, allowing for error-free configuration.

## Functional Capabilities
- **Status board Orchestration**: Mapping POS statuses (Pending, Cooking, Ready) to specific physical locations.
- **Hardware Agnostic Deployment**: Generating "Launch TV" links that work on any modern web browser.
- **Operational Clarity**: Using large, custom-colored ID displays to reduce customer crowding at the counter.

## Code Details (Admin Context)
- **State-Driven Rendering**: Uses the `DisplayConfig` and `ColumnConfig` interfaces to manage a complex tree of display logic while maintaining TypeScript safety.
- **Migration & Backwards Compatibility**: Includes a specialized "Old Logic Migration" block in the `useEffect` hook to ensure legacy screen configurations (v1) are automatically converted to the new multi-column format (v2) without manual intervention.
- **Firestore Real-time Sync**: Implements `onSnapshot` to ensure that any changes saved in the admin panel are reflected on the actual TV displays within milliseconds across the venue.
- **Lifecycle Management**: Integrates the standard `ConfirmationModal` for high-impact actions like "Factory Reset" or "Hardware Profile Deletion."
