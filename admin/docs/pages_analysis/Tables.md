# Table Management Page Analysis

## Purpose
The Table Management page transforms the physical dining area into a digital-first ordering environment. It handles the mapping of physical tables to the online ordering system, automates the generation of QR codes for "Scan-to-Order" workflows, and provides tools for branding the printed stationery that customers interact with.

## Key Features
- **Intelligent Layout Directory**:
    - Manages a directory of physical tables, including seating capacity and unique identification numbers.
    - Provides real-time status tracking (Active vs. Inactive) for the physical floor.
- **Automated QR Production Line**:
    - **Dynamic URL Encryption**: Generates secure links for each table (e.g., `token-based` identifiers) to identify exactly which table an order came from.
    - **Raw & Branded Exports**: Offers high-resolution PNG downloads for both pure QR codes and designer-branded booth cards.
- **QR Design Mockup Studio**:
    - A specialized tool for marketing teams to design table cards.
    - Allows uploading a custom brand background and precision-tuning the QR code's size and coordinates on the card.
- **Multi-Touchpoint Access**:
    - **Table-Specific QRs**: For self-ordering from a specific seat.
    - **Kiosk/Counter QR**: For self-service terminal ordering with a "Counter" fulfillment tag.
    - **General Menu QR**: For guest-only menu browsing without ordering capabilities.
- **Domain Resilience**:
    - Global Domain Configuration ensures that all generated QRs are always pointing to the correct deployment URL, even if the site moves.

## Functional Capabilities
- **Reduced Staff Friction**: Allowing customers to order and pay from the table without waiting for a server.
- **Brand Consistency**: Ensuring that every piece of QR stationery matches the restaurant's premium aesthetic through the Mockup Studio.
- **Operational Oversight**: Deactivating specific table links instantly if a section is closed for cleaning or maintenance.

## Code Details (Admin Context)
- **Asset Generation**: Uses `qrcode.react` for real-time SVG rendering and `Canvas API` for merging QR codes with background mockups.
- **Persistence**: Caches table data and design configurations locally to ensure the floor map is always instantly available.
- **Security**: Links are Base64 encoded to prevent easy "URL guessing" by malicious actors.
