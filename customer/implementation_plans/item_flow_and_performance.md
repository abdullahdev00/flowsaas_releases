# Implementation Plan: Item Flow, Caching & Performance

This plan outlines the steps to migrate the Menu from hardcoded data to a dynamic, high-performance, Firebase-backed system with robust caching.

## Phase 1: Foundation & Dependencies
**Goal:** Set up the necessary libraries and data types.

1.  **Install Dependencies:**
    *   `@tanstack/react-query`: For powerful asynchronous state management (caching, deduping, background updates).
    *   `@tanstack/react-query-persist-client` & `idb-keyval` (optional but recommended): To persist the menu cache to local storage/IndexedDB for *instant* loads on repeat visits.
    *   `clsx` or `tailwind-merge`: For cleaner class manipulation (if not already present).

2.  **Define TypeScript Interfaces (`src/types/menu.ts`):**
    *   `MenuItem` interface (id, title, description, price, imageUrl, category, isVegetarian, etc.).
    *   `MenuCategory` type (Starters, Mains, Desserts, etc.).

## Phase 2: Firebase Storage & Database Structure
**Goal:** Organize data for efficient retrieval.

1.  **Firestore Schema (`products` collection):**
    *   Documents will be individual menu items.
    *   **Fields:**
        *   `id`: string (auto-generated or slug)
        *   `title`: string
        *   `description`: string
        *   `price`: number
        *   `imageUrl`: string (full URL from Storage)
        *   `category`: string ("starters", "mains", "desserts", "signatures")
        *   `tags`: array ["bestseller", "vegetarian", "spicy"]
        *   `blurHash`: string (Optional: short string for blur placeholder)

2.  **Firebase Storage:**
    *   Bucket Structure: `/menu-items/{slug}-{timestamp}.webp`
    *   **Optimization:** We will manually upload optimized WebP images or use a cloud function to resize them. For now, we will assume images are uploaded in a "ready-to-serve" format (WebP, <100kb).

## Phase 3: Data Fetching Layer (The "Caching Plan")
**Goal:** Ensure the website feels instant.

1.  **React Query Setup:**
    *   Create a `QueryClient` with global settings:
        *   `staleTime`: 10 minutes (Menu doesn't change often).
        *   `gcTime` (cache time): 24 hours.
    *   Wrap the app in `QueryClientProvider`.

2.  **Product Service (`src/lib/api/products.ts`):**
    *   `fetchProducts()`: Function to get all products from Firestore.
    *   `fetchProductsByCategory(category)`: Helper to filter on the client or server.

3.  **Custom Hooks (`src/hooks/useMenu.ts`):**
    *   `useMenu()`: Returns `{ data, isLoading, error }`.
    *   This hook will use `useQuery` with the key `['menu']`.

## Phase 4: Image Performance Strategy
**Goal:** "Butter smooth" visual experience.

1.  **OptimizedImage Component:**
    *   Create `src/components/ui/OptimizedImage.tsx`.
    *   **Features:**
        *   Accepts `src`, `alt`, `className`.
        *   **Blur-up effect:** Show a solid color or small blurhash while the main image loads.
        *   **Lazy Loading:** `loading="lazy"` (except for above-the-fold images).
        *   **Error Handling:** Fallback image if source fails.
        *   **Animation:** specific `transition-opacity duration-500` class when the image finishes loading to avoid "pop-in".

2.  **Preloading Critical Assets:**
    *   For the "Hero" section or "Signatures", we might want to prioritize those images.

## Phase 5: Implementation Steps (Execution)

1.  Install dependencies.
2.  Create `src/types/menu.ts`.
3.  Set up `QueryClient` in `main.tsx`.
4.  Create `src/lib/api/products.ts` (fetching logic).
5.  Create `src/hooks/useMenu.ts`.
6.  Create `OptimizedImage.tsx` component.
7.  Refactor `Menu.tsx` to use `useMenu` hook and `OptimizedImage`.
8.  (Manual Step) Populate Firestore with the data currently in `Menu.json`.

## Approved Tools
- **TanStack Query (React Query)**: The industry standard for this requirements.
- **WebP Images**: Standard for web performance.
