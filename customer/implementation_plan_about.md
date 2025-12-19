# Implementation Plan: About Us Page & Updates

## 1. Goal
Create a dedicated `About Us` page matching the provided design and update the global navigation to include "About".

## 2. Navigation Updates
1.  **`Navbar.tsx`**:
    *   Replace "Location" (or add new) link with "About".
    *   Ensure active state highlighting works for `/about`.

## 3. About Page Architecture (`src/pages/About.tsx`)
We will reuse the `Layout` component and build specific sections.
1.  **`AboutHero`**:
    *   Large background image with overlay.
    *   "Est. 2015" badge.
    *   Title: "Taste the Tradition".
2.  **`OurStory`**:
    *   Split layout: Text content (History/Mission) vs. Image Grid.
    *   Features: "Passion on a Plate", "Fresh Ingredients" card, "Authentic Recipes" card.
3.  **`LocationContact`**:
    *   Grid of 3 info cards: Location (Map bg), Opening Hours (List), Contact Us (Phone/Socials).
    *   This replaces the standard Footer or sits above it as a major information block.
4.  **`Newsletter`**:
    *   "Join Our Community" form section.

## 4. Components Breakdown
*   **Reuse**:
    *   `Button` (atomic) for "Order Online" / "Subscribe".
    *   `Badge` (atomic) optional usage.
*   **New**:
    *   `src/components/modules/about/AboutHero.tsx`
    *   `src/components/modules/about/OurStory.tsx`
    *   `src/components/modules/about/LocationContact.tsx`
    *   `src/components/modules/about/Newsletter.tsx`

## 5. Execution Steps
1.  **Navbar**: Update links immediately.
2.  **Components**: Build the 4 new module components.
3.  **Page**: Compose `src/pages/About.tsx`.
4.  **Routing**: Add `/about` route to `App.tsx`.
