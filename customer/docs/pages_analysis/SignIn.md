# Customer Authentication & Onboarding Page Analysis

## Purpose
The Customer SignIn page is the gateway to personalized features like order history, favorited dishes, and the ledger (Khata) system. It is designed for maximum frictionless onboarding, supporting both Google OAuth and Email/Password flows. A key architectural goal of this page is to bridge the gap between anonymous browsing and recognized customer profiles while ensuring data integrity and account security.

## Key Features
- **OAuth & Federated Identity**:
    - **Google One-Tap Logic**: Implements `signInWithPopup` to allow users to authenticate using their primary Google account, significantly reducing drop-off rates for first-time visitors.
- **Unified Email Auth Flow**:
    - **Smart Register/Login Switch**: Intelligently detects if an email is registered. If missing, it automatically triggers account creation (`createUserWithEmailAndPassword`) followed by a verification email, handling both use cases in a single UI flow.
- **Intelligent Firestore Synchronization**:
    - **Document Mirroring**: Automatically creates or updates the `users` Firestore document upon every login, ensuring that Firebase Auth metadata (Display Name, Photo URL) is synced with the internal application database.
    - **Cross-Account Migration**: Features a robust "Email Migration" logic. If a user tries to log in with a new method (e.g., Google) but their email already exists under a legacy document (like a trial order), the system automatically migrates their order history and ledger stats to the new UID and deletes the stale document.
- **Security & Trust Signals**:
    - **Verification Lockout**: Prevents access to the full account until the user's email is verified (`emailVerified` flag), protecting the business from bot accounts.
    - **Friendly Error Translation**: Maps complex Firebase codes (e.g., `auth/weak-password`) to actionable, customer-facing advice with high visual contrast.
- **Transactional State Continuity**:
    - After login, the page uses `navigate(-1)` to return the user to their exactly previous context (like the Checkout or Product Detail page), ensuring the purchase intent is not interrupted.

## Functional Capabilities
- **Account Identification**: Mapping UIDs to persistent customer profiles.
- **Data Integrity Management**: Managing the lifecycle of user documents during login/registration events.
- **Onboarding UX**: Guiding users through the verification process with dedicated success/instructional screens.

## Code Details (Customer Context)
- **Batch Processing**: Uses Firestore `writeBatch` during account migrations to ensure that updating dozens of order documents to a new UID is an atomic "all-or-nothing" operation.
- **Normalization Engine**: Lowercases all emails before querying to prevent duplicate accounts caused by casing variations.
- **Visual Polish**: Employs a premium "Bounded" aesthetic with background blur effects, decorative gradient circles, and `animate-in` transitions to make the security interface feel like a premium part of the brand experience.
- **Link Hierarchy**: Intentionially directs "New Users" towards the Menu first via a low-profile CTA, prioritizing discovery over data collection.
