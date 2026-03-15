# 📱 HafizSons AI: WhatsApp Ordering System Implementation Plan

This document outlines the end-to-end technical roadmap for integrating WhatsApp AI ordering into the HafizSons ecosystem using **WhatsApp Cloud API** and **WhatsApp Flows**.

---

## 🏗️ 1. Architecture Overview

The system consists of four main layers:
1. **Frontend (WhatsApp):** The user interface (Flows) that opens inside WhatsApp.
2. **Logic Layer (Firebase Cloud Functions):** The middleware that handles incoming messages and Flow data.
3. **Intelligence (LLM):** OpenAI/GPT-4o to parse natural language or confirm order details.
4. **Persistence (Firestore):** Storing menu data for sync and incoming orders for the Admin App.

---

## 🏢 2. Phase 1: Meta Business Infrastructure

Before writing code, the Meta environment must be configured.

### Step 1: Meta Business Account
*   Register at [business.facebook.com](https://business.facebook.com).
*   Complete Business Verification (Required for high messaging limits).

### Step 2: WhatsApp Cloud API Setup
*   Create a "Business" type app at [developers.facebook.com](https://developers.facebook.com).
*   Add **WhatsApp** product to the app.
*   **Permanent Token:** Create a *System User* in Meta Business Suite and generate a permanent access token with `whatsapp_business_messaging` and `whatsapp_business_management` permissions.

---

## 🌊 3. Phase 2: WhatsApp Flows (The Menu UI)

WhatsApp Flows allows us to build a rich, app-like menu interface.

### UI Design (Flow JSON)
*   **Screen_1 (Categories):** A dynamic list of categories (e.g., Burgers, Drinks) fetched from Firebase.
*   **Screen_2 (Items):** Displays products filtered by the selected category.
*   **Screen_3 (Configuration):** Options for modifiers (e.g., "Add Cheese", "No Onions").
*   **Screen_4 (Checkout):** Review order summary and submit.

### Data Provider (The Secret Sauce)
Instead of static JSON, we use a **Data Endpoint**.
*   When a user opens the Flow, WhatsApp sends a POST request to our Firebase endpoint.
*   Our function queries Firestore for the `menu` and returns a JSON formatted for the Flow UI.
*   *Benefit:* If you disable an item in the Admin App, it disappears from WhatsApp instantly.

---

## 🔥 4. Phase 3: Firebase Integration

### 1. Webhook Configuration
Deploy a Firebase Cloud Function to handle Meta's HTTP requests.
```typescript
// Example Webhook Structure
export const whatsappWebhook = functions.https.onRequest(async (req, res) => {
    // 1. Verify Meta Webhook Challenge
    // 2. Handle Incoming Text (Trigger AI response)
    // 3. Handle Flow Submission (Save to 'orders' collection)
});
```

### 2. Multi-Tenant Logic (HafizSons Rule)
Every request must be mapped to a specific `clientId` and `branchId`.
*   Check `clientConfig.features.whatsappOrdering` before processing.
*   Store unique `whatsapp_phone_number_id` per client in the `config`.

---

## 🤖 5. Phase 4: The AI Conversation Flow

1.  **Greeting:** User sends "Hi". AI responds with a personalized greeting and an **"Order Now"** button.
2.  **Flow Trigger:** Clicking "Order Now" launches the WhatsApp Flow.
3.  **Submission:** Once the Flow is submitted, the AI sends a confirmation message: *"JazakAllah! Your order #1234 has been received. Your total is Rs. 1500."*
4.  **Admin Sync:** The order is pushed to `orders/{orderId}` with `source: 'whatsapp'`. The Admin app's real-time listener picks it up.

---

## 🛠️ 6. Implementation Checklist

| Priority | Task | Status |
| :--- | :--- | :--- |
| 🔴 **High** | Meta Business Account & Verification | Pending |
| 🔴 **High** | Register Dedicated WhatsApp Number | Pending |
| 🟡 **Med** | Firebase Webhook Deployment (Challenge Verification) | Draft |
| 🟡 **Med** | Flow JSON Layout Design | Draft |
| 🟢 **Low** | AI Personality & Prompt Tuning | Pending |

---

## 📜 7. Maintenance & White-Labeling
To scale this as a "Version 2.0" feature:
*   **Toggles:** Ensure the "Order on WhatsApp" button on the customer web app only shows if the feature is enabled in `clientConfig`.
*   **Analytics:** Track `order_source` to show clients how many orders came from WhatsApp vs. Web.

---

**Alhumdullilah, this plan covers the logic for a scale-ready WhatsApp AI ecosystem.**
