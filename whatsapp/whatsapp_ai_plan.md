# 🤖 WhatsApp AI Chatbot - Implementation Plan

This document outlines the architecture and execution plan for a **Branch-Aware WhatsApp AI Assistant** integrated directly into the HafizSons Electron POS (Admin) Software.

---

## 🏛️ 1. Core Architecture (Local-First)
Unlike traditional bots that use expensive Cloud Functions and Webhooks, this bot will run as a **Background Service** within the Electron Main Process.

- **Frontend (Vite)**: A management dashboard to scan QR codes, set AI prompts, and monitor chat logs.
- **Backend (Electron Main)**: A persistent Node.js service using `baileys` to maintain a direct socket connection with WhatsApp.
- **Database (Firestore)**: Syncs Menu items and pushes new Orders directly to the cloud.

---

## 🛠️ 2. Tech Stack
| Component | Technology | Rationale |
| :--- | :--- | :--- |
| **WhatsApp Library** | `baileys` | Light-weight, supports multi-device, runs in Node.js without a browser. |
| **AI Brain** | `Gemini Pro / OpenAI` | Industry-leading NLPs for understanding complex food orders. |
| **App Bridge** | `Electron IPC` | Communication between the Vite UI and the WhatsApp background worker. |
| **State Management** | `Local Storage + Firestore` | Keeps the session alive even after app restarts. |

---

## 🌓 3. "Branch-Only" Activation Logic
The bot will respect the **Real-time Status** of the branch:
1. **App Start**: When the Electron App opens, it checks if `whatsapp_enabled` is true in `clientConfig`.
2. **Branch Check**: If the Branch is toggled to "OFF/Closed" in the UI, the bot enters a **Silent Mode** (sending a 'Closed' auto-reply or doing nothing).
3. **Local Presence**: Since the bot runs on the restaurant's PC, it physically cannot work if the PC is off or the software is closed. **(Perfectly fits the requirement).**

---

## 🔄 4. The Ordering Flow
The process follows this sequence:
1. **Customer** sends a message to WhatsApp.
2. **Electron Worker** receives the message via `baileys`.
3. **AI Brain** processes the message with Menu context.
4. **AI** triggers a `createOrder` function call.
5. **Worker** adds the order document to Firestore.
6. **Worker** sends a confirmation back to the customer on WhatsApp.

---

## 🛤️ 5. Implementation Roadmap

### Phase 1: Connection & Authentication
- [ ] Install `baileys` in Electron Main.
- [ ] Create a "WhatsApp Connect" page in Vite.
- [ ] Support QR Code scanning and session persistence.

### Phase 2: AI Integration (Q&A)
- [ ] Connect Gemini API with a custom "HafizSons System Prompt".
- [ ] Provide AI with Menu data (Categories, Items, Prices).
- [ ] Implement basic chat response logic.

### Phase 3: AI Order-Taking (Tool Use)
- [ ] Set up "Function Calling" in the AI.
- [ ] Map AI output to Firestore `orders` schema.
- [ ] Handle order confirmation and branch-routing.

### Phase 4: UI & Logging
- [ ] Build a Chat Log viewer in the Admin app.
- [ ] Add analytics for Bot performance.

---

## 💰 6. Cost Analysis
- **Hosting**: $0 (Runs on your local PC).
- **WhatsApp API**: $0 (Using `baileys` bypasses official Meta message costs).
- **AI Cost**: Minimal (Gemini/OpenAI pay-as-you-go).

---
**Alhumdullilah, this architecture ensures a cost-effective, scalable, and secure AI system.**
