# Implementation Plan: Bistro Moderne Landing Page

## 1. Project Setup
- **Dependencies**: Install Tailwind CSS for styling.
  ```bash
  npm install -D tailwindcss postcss autoprefixer
  npx tailwindcss init -p
  ```
- **Configuration**: Update `tailwind.config.js` to match the design system.
  - **Colors**:
    - `primary`: `#D4AF37`
    - `primary-light`: `#E5C558`
    - `dark`: `#050505`
    - `surface`: `#121212`
    - `surface-light`: `#1E1E1E`
  - **Fonts**: `Plus Jakarta Sans`
  - **Border Radius**: Custom sizing.

## 2. Directory Structure
We will organize the code into standard React folder structure:
```
src/
├── components/          # Reusable UI components
│   ├── layout/          
│   │   ├── Navbar.tsx   # Sticky header
│   │   └── Footer.tsx   # Footer section
│   ├── sections/        # Page specific sections
│   │   ├── Hero.tsx     # Main banner
│   │   ├── MenuPreview.tsx # Signature Masterpieces
│   │   ├── Features.tsx # seamless Experience
│   │   ├── Heritage.tsx # Story/Interior section
│   │   └── Testimonials.tsx # Reviews
│   └── ui/              # Small shared elements (buttons, etc.)
├── App.tsx              # Main entry point combining sections
└── index.css            # Global styles & Tailwind imports
```

## 3. Component Breakdown

### A. Layout Components
1.  **`Navbar`**:
    *   Sticky positioning with backdrop blur.
    *   Logo/Brand Name ("Bistro Moderne").
    *   Navigation Links (Menu, Story, Location).
    *   "Order Online" CTA button.
    *   Mobile menu toggle.

2.  **`Footer`**:
    *   4-column grid (Brand info, Explore links, Visit info, Opening Hours).
    *   Social icons and simple copyright row.

### B. Section Components
3.  **`Hero`**:
    *   Full-width background image with overlay.
    *   "Opened Daily" badge with pulse animation.
    *   Main Headline ("Taste of Elegance").
    *   CTA Buttons ("Reserve a Table", "View Full Menu").

4.  **`MenuPreview` (Signature Masterpieces)**:
    *   Section title.
    *   Grid of 3 cards (Burger, Salad, Pizza).
    *   Each card features hover zoom effects, price, and description.

5.  **`Features` (Seamless Experience)**:
    *   Split layout: Text content vs. Grid of feature cards.
    *   Cards for "Curated Menu", "Secure & Fast", "Premium Delivery".

6.  **`Heritage` (Our Heritage)**:
    *   Split layout: Image side vs. Text side.
    *   "Design Meets Flavor" typography.

7.  **`Testimonials`**:
    *   Star rating display.
    *   Quote text.
    *   Author profile (Image + Name).

## 4. Global Styles & Assets
- **Fonts**: Import `Plus Jakarta Sans` and `Material Symbols Outlined` in `index.html`.
- **Scrollbar**: Custom gold/black scrollbar styling in `index.css`.
- **Images**: Use the URLs provided in the design snippet.

## 5. Next Steps
Once this plan is approved, I will:
1.  Install Tailwind CSS.
2.  Configure the theme.
3.  Create the folder structure.
4.  Implement components one by one.
