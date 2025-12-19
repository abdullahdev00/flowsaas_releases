# Implementation Plan: Menu Page & Component Refactoring

## 1. Goal
Create a dedicated `Menu` page based on the provided design, utilizing reusable components. Refactor existing code to simpler atomic components to ensure maintainability and consistency.

## 2. Refactoring Atomic Components
We will extract repeated UI elements into atomic components in `src/components/ui/`.
1.  **`Button`**:
    *   Variants: `primary` (Gold gradient/solid), `outline` (Border only), `ghost` (Text only), `icon` (Round icon buttons).
    *   Sizes: `sm`, `md`, `lg`, `icon`.
    *   Features: Hover effects, shadows, transitions.
2.  **`Badge`**:
    *   For "Bestseller", "Vegetarian", etc.
    *   Variants: `primary`, `glass` (blur).

## 3. New Function Components
1.  **`MenuItemCard`** (Refactoring existing card):
    *   For the grid display of food items.
    *   Props: `image`, `price`, `title`, `description`, `badge?`, `onAdd?`.
    *   This will replace the hardcoded cards in `MenuPreview.tsx` and be the main driver for the new Menu page.

## 4. Menu Page Architecture (`src/pages/Menu.tsx`)
1.  **Header Section** (Unique to Menu Page):
    *   Background image with overlay.
    *   Title "Our Menu" & descriptive text.
2.  **Filter Bar**:
    *   Sticky filtering navigation (All, Starters, Mains, Steaks, Deserts, Drinks).
    *   State management for currently selected category.
3.  **Menu Grid Sections**:
    *   **Chef's Signatures**: Highlighted section with larger cards (if applicable) or standard grid.
    *   **Categories**: Starters, Mains, Desserts sections using `MenuItemCard`.
4.  **CTA Section**:
    *   "Dietary Information" block at the bottom.

## 5. Directory Updates
```
src/
├── components/
│   ├── ui/
│   │   ├── Button.tsx       <-- NEW
│   │   ├── Badge.tsx        <-- NEW
│   │   └── Card.tsx         <-- NEW (Wrapper for uniform card styles)
│   ├── layout/
│   │   └── Layout.tsx       <-- NEW (Wrapper for Navbar + Footer to avoid repetition)
│   └── modules/menu/        <-- NEW (Menu specific complex components)
│       ├── MenuHero.tsx
│       ├── MenuFilters.tsx
│       └── MenuItemGrid.tsx
├── pages/
│   ├── Home.tsx             <-- Refactor current App.tsx content here
│   └── Menu.tsx             <-- NEW
└── App.tsx                  <-- Update to use Router (or simple state for now if no router)
```

## 6. Execution Steps
1.  **Install Router**: `react-router-dom` for navigation between Landing and Menu.
2.  **Atomic Design**: Create `Button` and `Badge` components first.
3.  **Refactor**: Update existing Landing page components to use new atoms.
4.  **Create Menu Components**: Build `MenuHero`, `MenuFilters`, `MenuItemCard`.
5.  **Assemble Page**: specialized `Menu` page.
6.  **Route**: Setup routing in `App.tsx`.
