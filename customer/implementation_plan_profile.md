# Implementation Plan: Profile Page

## 1. Goal
Create a dedicated `Profile` page matching the provided "Luxe Dining" design, while maintaining consistency with the current "Bistro Moderne" header and footer.

## 2. Page Architecture (`src/pages/Profile.tsx`)
We will reuse the `Layout` component and build specific sections.
1.  **Header Details**:
    *   Breadcrumbs (Home > Profile).
    *   Title: "My Profile" with description.
2.  **Profile Header Card**:
    *   User Avatar & Name with "Premium" badge.
    *   Member since date.
    *   Action buttons (Edit Photo, Logout).
3.  **Personal Information Form**:
    *   Inputs for First Name, Last Name, Email (Read-only), Phone Number.
4.  **Favorite Products**:
    *   Grid of favorite items (Truffle Risotto, Wagyu Burger, Spicy Tuna Roll).
    *   "View All" link.
    *   "Add to Cart" buttons.
5.  **Saved Addresses**:
    *   List of addresses (Home - Default, Office).
    *   "Add New" button card.
6.  **Action Bar**:
    *   "Discard Changes" and "Save Changes" buttons at the bottom.

## 3. Components Breakdown
*   **New Modules** (`src/components/modules/profile/`):
    *   `ProfileHeader.tsx`: Avatar and main user info.
    *   `PersonalInfo.tsx`: Form fields.
    *   `FavoriteProducts.tsx`: Grid of product cards.
    *   `SavedAddresses.tsx`: Address lists and add button.

## 4. Execution Steps
1.  **Components**: Build `ProfileHeader`, `PersonalInfo`, `FavoriteProducts`, `SavedAddresses`.
2.  **Page**: Compose `src/pages/Profile.tsx`.
3.  **Routing**: Add `/profile` route to `App.tsx`.
4.  **Navigation**: Ensure the Profile button in Navbar links to `/profile`.
