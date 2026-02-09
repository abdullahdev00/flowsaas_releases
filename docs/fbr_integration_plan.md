# FBR Integration Implementation Plan

Objective: Integrate the Point of Sale (POS) system with Pakistan's Federal Board of Revenue (FBR) for real-time invoice reporting.

## 🛠 Tech Stack Integration
- **Backend**: Firebase Cloud Functions (Node.js) for secure API communication.
- **Frontend**: React (Admin Panel) for credential management and receipt generation.
- **Protocol**: REST API (JSON) with Bearer Token authentication.

## 📋 Phase 1: Configuration & Metadata
As per project rules, this feature must be togglable.

- [ ] Add `fbr_integration: boolean` to `clientConfig.features`.
- [ ] Add `fbr_credentials` to client metadata in Firebase:
  ```json
  {
    "ntn": "string",
    "strn": "string",
    "pos_id": "string",
    "license_key": "string",
    "is_sandbox": "boolean"
  }
  ```

## 🚀 Phase 2: Firebase Cloud Functions (The Engine)
We will create a specific service to handle FBR communication to avoid exposing API keys on the frontend.

- [ ] **Function: `fbrSyncOrder`**
  - Trigger: Firestore `onCreate` or `onUpdate` for `orders` collection where `status === 'completed'`.
  - Logic: 
    1. Map Firestore order to FBR JSON format.
    2. Handle tax calculations (Standard, GST, etc.).
    3. Send POST request to FBR Endpoint.
    4. Store `fbr_invoice_number` and `qr_code` back in the order document.

## 🧾 Phase 3: Receipts & UI
- [ ] **Thermal Receipt (`ThermalReceipt.tsx`)**:
  - Add conditional section for FBR details.
  - Render QR Code using FBR-returned string.
- [ ] **Admin Settings**:
  - Create a "Compliance" tab in Settings.
  - Form to input FBR credentials.

## 🧪 Phase 4: Developer Testing
To test as a developer without a live POS ID:
1. **Mock Endpoints**: Use the FBR Sandbox URL.
2. **Local Mock Service**:
   ```typescript
   // src/services/fbr/mock.ts
   export const mockFBRSync = (order: any) => {
     return {
       invoice_number: `FBR-${Math.random().toString(36).substr(2, 9)}`,
       qr_data: "https://fbr.gov.pk/verify/123",
       status: "success"
     };
   }
   ```

## 📅 Roadmap
1. **Week 1**: Database schema updates & Admin UI for credentials.
2. **Week 2**: Firebase Function implementation with Sandbox testing.
3. **Week 3**: Receipt updates & Final Production migration.
