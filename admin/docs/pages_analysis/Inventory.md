# Inventory Page Analysis

## Purpose
The Inventory page is the "Vault" management system. It tracks the raw ingredients, packaging, and stock items that power the restaurant. Its primary objectives are to prevent food waste through expiry tracking, eliminate "stock-outs" through proactive alerts, and ensure financial accountability for physical assets.

## Key Features
- **Rigorous Asset Identification**:
    - Tracks every item with a unique ID and granular measurement units (e.g., grams, liters, boxes).
    - Maintains a "Stock Battery" (visual progress bar) that compares current quantity to initial inflow to visualize consumption speed.
- **Threshold & Reorder Intelligence**:
    - **Low Stock Alerts**: Automatically triggers a "Low Stock" state when an item hits a user-defined minimum threshold.
    - **Out-of-Stock Lock**: Visual cues for items that have reached zero, signaling immediate replenishment needs.
- **Expiry Protection Protocol**:
    - **Proactive Warnings**: The system flags items "Expiring Soon" based on a configurable lead time (e.g., alert 7 days before milk expires).
    - **Safety Badges**: Distinct red "Expired" badges to prevent accidental use of spoilt ingredients.
- **High-Efficiency Filtering**:
    - Ability to filter by "Status Matrix" (e.g., view only items that are Expired or Low Stock).
    - Global search for rapid item lookup.
- **Multi-Device Adaptability**:
    - **Desktop**: A comprehensive data grid for back-office audits.
    - **Mobile/Tablet**: A ruggedized card layout designed for fast scanning and updates while standing in a storage room or walk-in freezer.

## Functional Capabilities
- **Demand Forecasting**: Visualizing how quickly stock is being depleted through the Stock Battery.
- **Quality Assurance**: Enforcing strict adherence to expiration dates via the Expiry Protocol.
- **Procurement Planning**: Generating reorder lists by filtering for "Low Stock" assets.

## Code Details (Admin Context)
- **Local Caching**: Uses `localStorage` to cache inventory data, ensuring zero-latency startup on sub-sequent visits.
- **Timestamp Strategy**: Includes a `safeToDate` helper to handle both live Firebase timestamps and serialized JSON timestamps from the cache.
- **Operational Safety**: Requires formal confirmation for all deletions and stock modifications.
