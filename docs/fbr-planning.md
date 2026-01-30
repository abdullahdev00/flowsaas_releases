# FBR POS Integration Planning 🇵🇰

This document outlines the roadmap and technical requirements for integrating the **Hafizsons POS** system with the **Federal Board of Revenue (FBR)** for real-time sales reporting.

---

## 🏗️ 1. Roles & Responsibilities

### 👨‍💻 Developer's Work (Antigravity/Team)
- **API Integration:** Develop the module to send JSON data to FBR's REST APIs.
- **Handling Responses:** Parse the FBR Invoice Number (IRN) and store it with the order.
- **QR Code Generation:** Update the receipt printing logic to include the FBR-mandated QR code.
- **Feature Toggle:** Implement a field in `clientConfig` (`isFbrEnabled`) to enable this for specific restaurants.
- **Environment Management:** Handle Sandbox (Testing) vs Production credentials.

### 🏪 Restaurant Owner's Work (The Client)
- **Tax Registration:** Must have a valid **NTN** and **STRN** (Sales Tax Registration).
- **Tier-1 Status:** Register as a "Tier-1 Retailer" on the FBR portal.
- **IRIS Setup:** Generate **POS ID** and **Access Token** from the FBR IRIS portal for each branch/station.
- **Payment:** Pay the FBR POS fee (if applicable) for integration.

---

## 🛠️ 2. Technical Integration Method

FBR uses a RESTful API for communication. Data is sent in **JSON** format.

### API Endpoint (Example)
- **Live:** `https://esp.fbr.gov.pk:8244/FBR/v1/api/Live/PostData`
- **Method:** `POST`
- **Headers:** 
  - `Authorization: Bearer <TOKEN>`
  - `Content-Type: application/json`

### Data Payload Structure
The POS must send details like:
- `POSID` (Unique ID for the register)
- `InvoiceNumber` (Our internal ID)
- `DateTime` (ISO format)
- `Items` (Array of items with Name, Price, Tax Rate, Tax Amount)
- `PaymentMode` (Cash/Card)
- `TotalBill`, `TotalTax`, `Discount`

### Response from FBR
FBR will return a 16-digit **FBR Invoice Number**.
This number **MUST** be printed on the thermal receipt along with a QR code for customer verification.

---

## 📋 3. Step-by-Step Procedure

### Phase 1: Registration
1. Owner logs into **IRIS (fbr.gov.pk)**.
2. Navigates to **POS Registration**.
3. Enters Branch details and gets a **POS ID** and **Token**.

### Phase 2: Configuration
1. Developer adds the **POS ID** and **Token** to the restaurant's settings in the `handler`.
2. Enable `features.fbr_integration = true` in `clientConfig`.

### Phase 3: Testing (Sandbox)
1. Use FBR Sandbox credentials to send "dummy" invoices.
2. Verify that FBR accepts the data and returns a success code.
3. Check the Printed Receipt for the QR code.

### Phase 4: Go-Live
1. Update URL to FBR Live Endpoint.
2. Add the real Credentials.
3. Every final "Checkout" will now hit FBR servers before/during printing.

---

## 🛑 4. Critical Considerations
- **Offline Mode:** If FBR servers are down, the POS should queue the invoices and send them later (FBR allows a specific window for delayed reporting).
- **Tax Calculation:** Ensure internal tax calculations (GST 13%, 16%, etc.) match FBR's expected values perfectly.
- **Refunds:** Implement a way to report "Credit Notes" (Return/Canceled orders) to FBR so tax is deducted back.

---

## 📅 Roadmap
- [ ] Research specific GST rates for the client's city (Pindi/Lahore/Khi).
- [ ] Create a "Tax Settings" page in Admin.
- [ ] Build the FBR API Service in the `handler` or `admin`.
- [ ] Update `PosReceipt.tsx` to show FBR logo and QR.

---

## 💳 5. Payment Gateway Integration (JazzCash, EasyPaisa, Raast)

This section explains how we will handle online payments in the **Customer App**.

### 🏗️ Roles & Responsibilities

#### 👨‍💻 Developer's Work (Antigravity/Team)
- **Integration Logic:** Writing code to initiate payment requests (Checkout).
- **Webhooks/Callbacks:** Creating endpoints to receive "Success/Failure" signals from the gateway.
- **UI/UX:** Building the payment selection screen (JazzCash, Card, Raast QR).
- **Security:** Ensuring all transactions are signed with the merchant's secret key (Hash) to prevent fraud.

#### 🏪 Restaurant Owner's Work (The Client)
- **Account Creation:** Register as a **Merchant** on JazzCash Business, EasyPaisa, or an aggregator like PayFast/Safepay.
- **Credentials:** Providing the **Merchant ID**, **Password**, and **Secret Hash Key** (which we will put in the `handler` settings).
- **Bank Linking:** Linking their business bank account to the gateway to receive funds (usually 24-48 hours settlement).

---

### 🛠️ Integration Architecture

We have two main paths:

#### Option A: Direct Integration (Harder)
- Connect directly to JazzCash API and EasyPaisa API.
- **Pros:** No extra transaction fees.
- **Cons:** More development work; managing multiple APIs.

#### Option B: Aggregator Service (Recommended)
- Use a service like **PayFast**, **Safepay**, or **Bsecure**.
- **Pros:** One API for JazzCash, EasyPaisa, Visa/Mastercard, and Raast.
- **Cons:** Small transaction fee (usually 2-3% + fixed amount).

---

### 🔄 The Flow of Money
1. **Initiate:** Customer clicks "Pay Now". Our app sends a request to the Gateway with the total amount and a unique Order ID.
2. **Payment:** Customer enters their Mobile Wallet number or Card details on the Gateway's secure page.
3. **Verification:** Gateway processes the payment and sends a "POST" request (Webhook) to our server.
4. **Completion:** Our system verifies the signature, marks the order as "Paid", and sends it to the Kitchen.

---

### 📅 Next Steps for Online Payments
- [ ] Decide between Direct Integration vs Aggregator (Recommend Aggregator for speed).
- [ ] Add "Payment Keys" fields to the Client Provisioning modal in the Handler.
- [ ] Create a `paymentService` to handle `MD5/SHA256` hashing required by Pakistani gateways.

---

**Alhumdullilah, bridging the gap between digital wallets and dining tables.**
