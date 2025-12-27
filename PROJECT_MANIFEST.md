# 🏗️ Hafiz Sons - Enterprise SaaS Architecture Manifest

This document serves as the "Global Memory" and "Coding Law" for the entire project. Every component, page, and script must follow these rules to ensure the system is scalable to 1000+ clients.

---

## 🚩 1. Feature Flagging (Toggling)
**The Rule:** No major feature should be hardcoded as "always on." Every feature must check a toggle from the `clientConfig`.

- **Admin App**: Check `config.features.featureName` before rendering buttons or pages.
- **Customer App**: Check `config.features.featureName` for things like "Online Payment," "Loyalty Points," or "Table Ordering."
- **Handler**: The single source of truth that manages these Booleans for each client.

## 🎨 2. Design System (White-Labeling)
**The Rule:** Avoid hardcoded hex colors (e.g., `#D4AF37`) inside components.
- Use **Tailwind CSS Variables** (e.g., `primary`, `surface`).
- These variables are mapped to CSS variables (`--brand-primary`) which are injected at runtime based on the client's profile.

## 📦 3. Versioning Strategy
**The Rule:** Always develop on the latest Master code.
- Features for "Version 2.0" or "Version 3.0" are code-protected by flags.
- **Trial Systems**: New features can be enabled for specific clients for a "Trial Period" via the Handler.

## 📜 4. Project Structure (Multi-Tenant)
- `/handler`: The "Brain." Manages clients, plans, and deployments.
- `/admin`: The "Body." Generic POS & Management UI.
- `/customer`: The "Interface." Generic Ordering UI.
- `/clients (Future)`: Metadata, logos, and specific `.env` for each client.

---

**Note to AI (Antigravity):** Whenever a new page or component is requested, always ask: *"Should this be a togglable feature?"* and ensure it respects the `clientConfig`.

**Alhumdullilah, this is the foundation of a Scale-Ready Empire.**
