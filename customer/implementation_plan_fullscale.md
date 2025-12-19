# Comprehensive Scalable Implementation Plan: Bistro Moderne (Firebase Edition)

This plan outlines the roadmap to transform the current static frontend into a fully functional, scalable, and professional web application using **Firebase** as the backend.

## 1. Architecture & Tech Stack

*   **Frontend**: React (Vite) + Tailwind CSS (Existing).
*   **Backend / Database**: **Firebase Cloud Firestore** (NoSQL).
*   **Authentication**: **Firebase Authentication** (Google One Tap / Google Sign-In).
*   **State Management**:
    *   **Global Client State (Cart, UI)**: `Zustand` (Lightweight, supports persistence).
    *   **Server State**: `TanStack Query` (Optional, for caching non-realtime data) OR direct **Firestore Real-time Listeners** (for live updates).
*   **Storage**: **Firebase Storage** (for images).
*   **Styling**: Tailwind CSS.
*   **Routing**: React Router DOM.

## 2. NoSQL Data Model (Firestore)

We will use a document-based structure optimized for read performance.

1.  **`users` (Collection)**:
    *   `uid` (Document ID matching Auth UID).
    *   `email`, `displayName`, `photoURL`, `phoneNumber`.
    *   `role` (customer/admin).
    *   `createdAt` (Timestamp).
    *   **Sub-collection: `addresses`**: Stores saved addresses for the user.
    *   **Sub-collection: `favorites`**: Stores favorite product IDs.

2.  **`products` (Collection)**:
    *   Document ID (Auto-generated).
    *   `name`, `description`, `price` (Number).
    *   `image` (URL from Storage).
    *   `category` (String or Reference).
    *   `isAvailable` (Boolean).
    *   `isFeatured` (Boolean - for "Chef's Choice").
    *   `tags` (Array of strings, e.g., ["spicy", "vegan"]).

3.  **`categories` (Collection)**:
    *   `name`, `slug`, `sortOrder`.

4.  **`orders` (Collection)**:
    *   `userId` (String).
    *   `items` (Array of objects: `{ productId, name, price, quantity, specialInstructions }`).
    *   `subtotal`, `tax`, `total`, `status` (pending, preparing, delivered).
    *   `shippingAddress` (Object).
    *   `createdAt` (ServerTimestamp).

## 3. Implementation Phases

### Phase 1: Infrastructure & Configuration
*   [ ] **Initialize Firebase**: Create a project using the Firebase CLI/MCP or Console.
*   [ ] **Config**: Add `firebaseConfig` to `src/firebase.ts`.
*   [ ] **Security Rules**: Set up Firestore and Storage rules (Read-public for products, Write-admin; User data private).
*   [ ] **Google Auth Setup**: Enable Google Provider in Firebase Console.

### Phase 2: State Management & Integration
*   [ ] **Install Dependencies**: `npm install firebase zustand`.
*   [ ] **Firebase Helper**: Create `src/lib/firebase.ts` to export initialized `db`, `auth`, `storage`.
*   [ ] **Auth Store**: Create `useAuthStore` in Zustand to listen to `onAuthStateChanged`.
*   [ ] **Cart Store**: Ensure `useCartStore` persists to localStorage.

### Phase 3: Domain Implementation

#### A. Authentication (Google One Tap)
*   [ ] **Login Component**: Implement a simplified "One Tap" or Google Sign-In button interaction.
*   [ ] **Profile Sync**: When a user signs in, create/update their document in the `users` collection.
*   [ ] **Profile Page**: Bind real data to the Profile UI (Name, Avatar, saved addresses).

#### B. Dynamic Menu & Home
*   [ ] **Data Seeding**: Create a script or manual entry to upload existing static menu items to Firestore.
*   [ ] **Refactor Menu Page**:
    *   Fetch `products` collection.
    *   Implement Client-side filtering by category.
*   [ ] **Refactor Home Page**:
    *   Fetch `products` where `isFeatured == true` for the `MenuPreview` section.

#### C. Checkout Flow
*   [ ] **Order Creation**: Implement `createOrder` function using Firestore `addDoc`.
*   [ ] **Transaction Safety**: Ensure stock/validations (if strict inventory is needed, otherwise simple creation).
*   [ ] **Success Feedback**: Show a success page or toast after order placement.

### Phase 4: Polish & Scalability
*   [ ] **Image Optimization**: standardized image aspect ratios.
*   [ ] **Performance**: Use Firestore `limit` and `startAfter` for pagination if the menu grows large.
*   [ ] **Loading States**: Add skeletons while fetching data.

## 4. Immediate Action Plan
1.  **List Projects**: Check for existing Firebase projects.
2.  **Create Project**: If none, create `bistro-moderne-web`.
3.  **Init Code**: Set up the `firebase.ts` file.
