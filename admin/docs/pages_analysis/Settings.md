# System Settings Page Analysis

## Purpose
The Settings page is the comprehensive "Command & Control" hub for the entire Hafiz Sons platform. It translates high-level business logic into systemic constraints and behaviors. From financial rules (taxation/charges) to operational boundaries (opening hours/delivery zones) and security protocols (hashing/anti-spam), this module define the "Playbook" that the POS, Customer App, and Dispatchers must follow.

## Key Features
- **Global Operational Gate**:
    - A master "Shop Open/Closed" toggle that instantly synchronizes across all high-traffic interfaces (Admin POS and Customer Website), providing absolute control over order intake.
- **Financial Architecture & Logic**:
    - **Dynamic Surcharge Engine**: Configurable toggles for Sales Tax, Service Charges, and Packaging fees.
    - **Delivery Logic**: Management of delivery fees and "Free Delivery" spending thresholds, allowing for agile responses to changing fuel costs or marketing strategies.
- **Unified Order Orchestration**:
    - Configuration of supported fulfillment modes (*Delivery*, *Pickup*, *Dine-in*, *Counter*).
    - **Payment Timing Protocol**: Defines exactly when a customer is expected to pay (e.g., "Pay at Counter" for Dine-in vs. "Cash on Delivery" for home orders).
- **VIP & Retention Logic**:
    - **Automated CRM Thresholds**: Mathematical definitions for ROI-driven VIP status. Setting a "Spend" or "Order Count" threshold triggers the automated customer classification system across the platform.
- **Security & Fraud Prevention**:
    - **Hashed Maintenance PIN**: Secure credential management using the `hashSecurityPin` utility to protect administrative controls.
    - **Anti-Spam Guard**: A "Rate-Limiting" configuration that blocks customers after excessive failed promo-code attempts, safeguarding the restaurant's marketing budget.
- **Daily Sequence Control**:
    - Manual override to reset the daily order counter (e.g., resetting to #001 every morning), ensuring clean daily operational logs.

## Functional Capabilities
- **Brand Identity Management**: Updating the global restaurant name, address, and contact details used in digital receipts and web metadata.
- **Operating Schedule Enforcement**: Managing detailed opening and closing times for every day of the week, including order cut-off buffers.
- **System Hardening**: Managing the internal maintenance security pin to prevent unauthorized personnel from modifying platform settings.

## Code Details (Admin Context)
- **Centralized Config Pattern**: Centralizes diverse parameters into a single `RestaurantSettings` interface, ensuring type safety regardless of which subsystem is reading the configuration.
- **Double-Layer Security**: Uses a dedicated `security` collection in Firestore to store sensitive hashed data (like PINs), separate from the general operational `restaurant` settings.
- **Resilient Sync Engine**: Features a "Local-First" caching strategy (`localStorage`) that allows the UI to render configuration instantly while awaiting the primary Firestore document fetch.
