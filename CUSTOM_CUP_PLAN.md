# 🍦 Implementation Plan: Custom Multi-Scoop Cups

This document outlines the architecture and implementation steps to support "Make Your Own Cup" functionality in the Hafiz Sons POS system.

## 1. Overview
The goal is to allow staff to add a single item (e.g., "Medium Cup") to the cart while selecting multiple distinct flavors for the scoops. The total price will be a sum of the individual scoop prices based on their category (Classic, Standard, Premium).

## 2. Data Model Changes

### A. Flavor Metadata
Flavors in the database need to carry their "Scoop Price" or "Category".
```typescript
interface Flavor {
  id: string;
  label: string;
  isAvailable: boolean;
  category: 'classic' | 'standard' | 'premium';
  // Optional: override prices if they don't follow a global rule
  scoopPrice?: number; 
}
```

### B. Product Metadata
Products that support multiple scoops will have a new property:
```typescript
interface MenuItem {
  // ... existing fields
  isCustomizable?: boolean;
  maxScoops?: number;
}
```

### C. Cart Item Enhancement
The `CartItem` needs to store the selected scoops.
```typescript
interface SelectedScoop {
  flavorId: string;
  flavorLabel: string;
  price: number;
}

interface CartItem extends MenuItem {
  // ... existing fields
  selectedScoops?: SelectedScoop[];
}
```

## 3. UI/UX Workflow

### 🟢 Phase 1: Product Selection
1. Staff member clicks on a "Customizable" item (e.g., **Medium Cup**).
2. Instead of immediately adding to cart, a **Scoop Selection Modal** opens.

### 🟡 Phase 2: Scoop Selection Modal
1. The modal shows the required number of slots (e.g., 3 for Medium).
2. For each slot:
   - Staff clicks a "Choose Flavor" button.
   - A searchable list of flavors appears, grouped by category.
   - Pricing is shown next to each flavor (e.g., Classic: 90, Standard: 100, Premium: 150).
3. The modal calculates the real-time total.
4. **Validation**: All slots must be filled (or "None" selected if allowed) before adding to cart.

### 🔴 Phase 3: Cart Display
- The item appears as **"Medium Cup"**.
- Beneath the title, selected flavors are listed:
  - *1x Kulfa Badam (Classic)*
  - *1x Blue Berry (Standard)*
  - *1x Dairy Milk (Premium)*
- Total price reflects the sum (e.g., 340).

## 4. Implementation Steps

### Step 1: Admin Menu Editor
- Update the `Menu.tsx` component to allow marking an item as "Customizable" and setting `maxScoops`.
- Add a way to assign "Scoop Prices" to flavors or categories.

### Step 2: Custom Scoop Modal
- Create `CustomScoopModal.tsx` in `admin/src/components/ordertaker/`.
- This modal will manage the local state of selected scoops.

### Step 3: Shopping Cart Logic
- Update the `addToCart` logic in `OrderTaker.tsx` to handle `selectedScoops`.
- Ensure the total price calculation includes the base price + scoop prices.

### Step 4: Receipt & Kitchen Display
- **Receipt**: Update `OrderReceipts.tsx` to loop through `selectedScoops` and display them elegantly.
- **Kitchen**: Ensure the kitchen display shows the flavors so the staff knows which scoops to serve.

## 5. Proposed Pricing Logic (Based on Menu)
| Scoop Category | Multi-Scoop Price |
| :--- | :--- |
| **Classic** | 90 |
| **Standard** | 100 |
| **Premium** | 150 |

*Note: These values can be made configurable in the Admin Settings.*

---
**Alhumdullilah, this addition will make the system perfect for modern ice cream parlours.**
