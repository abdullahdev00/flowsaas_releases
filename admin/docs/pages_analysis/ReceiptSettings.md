# Receipt Architecture Page Analysis

## Purpose
The Receipt Architecture page is a specialized design utility used to configure the restaurant's physical output. Since thermal receipts are often the only physical interaction a customer has with the brand, this module allows for precise control over branding, information transparency, and layout efficiency. It ensures that the kitchen, dispatcher, and customer all receive the exact level of detail required for their specific context (Counter vs. Delivery) without wasting paper.

## Key Features
- **Multi-Width Thermal Support**:
    - Hardware-agnostic configuration for both `58mm` (narrow) and `80mm` (standard) thermal printers, automatically adjusting text scaling and margins.
- **Contextual Layout Engine**:
    - Dedicated architecture profiles for four distinct production flows: *Delivery*, *Dine-in*, *Pickup*, and *Self-Service Kiosks*.
    - **Smart Defaults**: For example, Dine-in receipts are configured to hide sensitive customer logistics, while Delivery receipts prioritize them.
- **Granular Component Toggles**:
    - One-click control over specific information blocks: Order Metadata, Itemized Manifests, Financial Breakdowns, and Branded Footers.
- **Dynamic Footer & Marketing**:
    - Supports custom greetings and **QR Code injection** in the footer for driving traffic to social media or digital feedback forms.
- **Live Visualizer (WYSWYG)**:
    - A high-fidelity "Live Output Simulation" that renders a mock order side-by-side with the settings panel. This allows administrators to verify the "information density" and "paper length" before committing changes to the live system.
- **Resilient Data Persistence**:
    - Implements a hybrid save strategy that updates Firestore while maintaining an offline backup in `localStorage` for mission-critical reliability during print-heavy service hours.

## Functional Capabilities
- **Paper Optimization**: Disabling non-essential sections to reduce thermal paper consumption.
- **Privacy Enforcement**: Hiding customer contact data on in-house receipts.
- **Logistics Enhancement**: Ensuring large, readable "Order Numbers" and "Delivery Instructions" are present for external orders.

## Code Details (Admin Context)
- **Component Synergy**: Heavily utilizes the `OrderReceipts` component in "Preview Mode" to ensure total parity between the settings view and the actual printing logic.
- **Incremental Merging**: Uses an "Update & Merge" strategy when fetching settings from the database, ensuring newly introduced platform features (like a new receipt field) don't overwrite the restaurant's existing custom footers.
- **High-Response UX**: Features a specialized "Unsaved Changes" detector and a "Factory Reset" failsafe to protect the operational state.
