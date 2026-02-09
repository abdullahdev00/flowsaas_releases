# Supplier Ledger Page Analysis

## Purpose
The Supplier Ledger page acts as the "Accounts Payable" control center for the restaurant. It focuses on the B2B side of the business, managing relationships with vendors who provide raw materials, ingredients, and services. The primary goal is to maintain a transparent and accurate record of all material costs and outstanding liabilities, ensuring that the business stays in good standing with its partners.

## Key Features
- **Centralized Vendor Profiles**:
    - Tracks essential supplier metadata: Business Name, Point of Contact, Phone Numbers, and Supply Category (e.g., *Poultry*, *Packaging*, *Dairy*).
- **Consolidated Balance Tracking**:
    - Provides an at-a-glance view of the "Current Balance" for every vendor, acting as a real-time monitor of total corporate debt.
- **Embedded Transaction Ledger**:
    - A detailed "Khata" view for each supplier that logs every interaction—both purchases (which increase the balance) and payments/settlements (which decrease it).
- **Financial Integrity Maintenance**:
    - **Orphan-Free Deletion**: When a supplier is removed, the system performs a `writeBatch` operation to securely purge all related transaction logs from the `supplier_transactions` collection, preventing data drift.
- **Operational Liquidity Insight**:
    - Helps the administrative team understand their immediate financial obligations, facilitating better cash flow planning for the coming month.

## Functional Capabilities
- **Vendor Onboarding**: Quickly adding new suppliers to the system as the supply chain expands.
- **Dispute Resolution**: Providing a verifiable transaction history when reconciling invoices with vendor statements.
- **Category-Based Spend Analysis**: Understanding where the majority of raw material costs are concentrated across different vendor categories.

## Code Details (Admin Context)
- **Data Lifecycle**: Uses a relational-style architecture within Firestore, mapping `suppliers` to a sub-collection of `supplier_transactions`.
- **Reliability Engineering**: Implements a confirmation-gate for vendor deletion due to the destructive nature of removing financial history.
- **Performance**: Fetches the core supplier list using `onSnapshot` for instant reactive updates when balances are modified by the inventory or finance modules.
