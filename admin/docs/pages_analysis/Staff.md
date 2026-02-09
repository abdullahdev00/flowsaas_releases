# Staff Management Page Analysis

## Purpose
The Staff Management page is the human resource and security nerve center of the platform. It goes beyond simple user management by providing a high-fidelity environment for tracking attendance, enforcing strict Role-Based Access Control (RBAC), and managing financial accountability (Cash Reconciliation) for personnel. It ensures that the right people have access to the right tools while maintaining a transparent log of their work habits and financial liabilities.

## Key Features
- **Granular Permissions (RBAC)**:
    - **Per-Page Authorization**: Assign staff access to specific modules (e.g., Kitchen staff only see the *Kitchen* page, while Order Takers see the *POS*).
    - **Category & Method Filters**: Restricted visibility for specific menu categories (e.g., a "Pizza Chef" only sees the *Pizza* category in the menu management).
- **Digital Punch-Clock (Attendance)**:
    - **Shift-Aware Late Detection**: Automatically compares check-in times against individual `shiftStart` profiles (e.g., 10:00 AM) to flag late arrivals.
    - **Lifecycle Tracking**: Supports *Present*, *Absent*, *Half-day*, and *Leave* statuses with automated monthly aggregation for payroll.
- **Cash Trace (Financial Reconciliation)**:
    - A mission-critical module for Superadmins to monitor "Cash in Hand." It tracks the flow of money through Riders and Cashiers, ensuring total intake matches physical currency.
- **Staff Performance Analytics**:
    - Deep-dive metrics that correlate staff activity with operational efficiency, such as order throughput and attendance consistency.
- **Automated Account Provisioning**:
    - Uses a secondary Firebase Auth instance to register new staff accounts in the background, ensuring the active administrator's session remains uninterrupted.

## Functional Capabilities
- **Access Control**: Preventing unauthorized staff from viewing sensitive financial data or modifying restaurant settings.
- **Payroll Preparation**: Providing a verifiable attendance and salary ledger to expedite monthly payments in the *Expenses* module.
- **Theft Prevention**: Real-time monitoring of staff wallet balances to identify discrepancies in cash collection.

## Code Details (Admin Context)
- **Multi-View Engine**: Implements a state-driven layout switcher (`directory`, `attendance`, `cash`) to manage three distinct complex workflows within a single page component.
- **Batch Data Integrity**: Utilizing `writeBatch` to perform clean deletions (removing a staff profile and all their historical attendance records) to prevent database bloat.
- **Security Logic**: Enforces a strict Superadmin-only gate for sensitive actions, returning an "Access Denied" view for lower-tier accounts to protect systemic integrity.
