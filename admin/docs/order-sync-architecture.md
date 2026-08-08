# Order Sync Architecture
## `useOrderStore` — Data Source & Firebase Listener Rules

---

## Modes Overview

The system operates in 3 distinct modes. **Each mode is mutually exclusive** for the Firebase listener.

```
┌─────────────────────────────────────────────────────────────────────┐
│                         isMongoLocalEnabled?                         │
│                                                                       │
│       YES ──────────────────────► MONGO MODE (this doc's focus)      │
│                                                                       │
│       NO ──► isLocalFirst && isServerOnline?                          │
│                  │                                                    │
│                 YES ──────────────────────► HYBRID MODE              │
│                  │                                                    │
│                  NO ──────────────────────► CLOUD MODE               │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🍃 MONGO MODE (isMongoLocalEnabled = true)

### Rule #1 — Firebase listener HAMESHA band hoga
Jab Mongo mode ON hai, Firebase `onSnapshot` listener start hi nahi hoga.
**Koi fallback nahi** — Firebase se koi data nahi aayega.

```
isMongoLocalEnabled = true
        │
        ▼
Firebase listener = SKIP (return early)
        │
        ▼
Only source: Mongo polling (har 3 sec)
        │
        ├── Mongo ONLINE  → orders fetch hote hain ✅
        └── Mongo OFFLINE → orders array stale rehta hai (no crash, no fallback) ⚠️
```

### Rule #2 — Offline mein fallback NAHI
Agar Mongo server offline ho jata hai:
- Orders **refresh nahi hote** (last fetched data screen pe rehta hai)
- Firebase listener **start nahi hota**
- Browser PouchDB (unsynced fallback) **sirf** un orders ke liye chalta rahega jo `isProvisional = true` hain

### Rule #3 — Mode disable hone par
Jab `isMongoLocalEnabled` false ho jata hai:
- Store `useLocalServerStore.subscribe` ke through re-sync trigger hoga
- Jo bhi mode active hoga (Hybrid ya Cloud), us ko follow karega
- Firebase listener wapas start hoga (Cloud mode mein)

---

## ☁️ CLOUD MODE (isMongoLocalEnabled = false, isLocalFirst = false)

```
Firebase onSnapshot listener = ACTIVE (real-time)
Browser PouchDB polling       = ACTIVE (unsynced fallback orders)
Mongo polling                 = OFF
Local server polling          = OFF
```

`_source` tags:
- Firebase orders → `'cloud'`
- Browser fallback → `'browser_fallback'`

---

## 🔀 HYBRID MODE (isMongoLocalEnabled = false, isLocalFirst = true, isServerOnline = true)

```
Firebase onSnapshot listener = SKIP (suspended for performance)
Local server polling (3001)  = ACTIVE (har 3 sec)
Browser PouchDB polling      = ACTIVE
Mongo polling                = OFF
```

`_source` tags:
- Local server orders → `'local_server'`
- Same order found in cloud too → `'both'` (synced ✅)
- Browser fallback → `'browser_fallback'`

---

## 🔁 mergeOrders Priority Order

```
Priority 1 (Base):    Cloud orders        → _source = 'cloud'
Priority 2 (Overlay): Local server orders → _source = 'local_server' or 'both'
Priority 3 (Top):     Browser fallback    → _source = 'browser_fallback' (provisional only)
```

Agar same order dono jagah mila (cloud + local), aur local newer/provisional hai:
```
_source = 'both' → Green Server icon + Blue Cloud icon dono dikhte hain ✅
```

---

## 🎨 Icon Logic (OrderListItem.tsx)

| Icon | Color | Condition |
|------|-------|-----------|
| ☁️ Cloud | Blue | `_source === 'cloud'` OR `_source === 'both'` |
| 🖥️ Server | 🟢 Green | `_source` is local AND `isSynced === true` OR `_source === 'both'` |
| 🖥️ Server | 🔴 Red | `_source` is local AND `isSynced === false` (not yet uploaded to cloud) |

---

## 🔧 skipCloudListener Condition (useOrderStore.ts)

```ts
// BEFORE (bug): Mongo mode pe bhi Firebase chal raha tha
const skipCloudListener = isLocalFirst && deviceRole === 'client' && isServerOnline;

// AFTER (fixed): Mongo mode pe Firebase HAMESHA skip
const skipCloudListener =
    isMongoLocalEnabled ||  // ← Mongo mode: unconditional skip
    (isLocalFirst && deviceRole === 'client' && isServerOnline); // ← Hybrid mode
```

---

## 📋 Re-sync Trigger

`useLocalServerStore.subscribe` watches these flags:
- `isLocalFirst`
- `localServerIp`
- `isServerOnline`
- `isMongoLocalEnabled`
- `isMongoOnline`

Jab bhi in mein se koi change ho, store automatically re-sync karta hai current page ke saath.
Isliye mode switch karne par orders toot-phoot nahi hote.

---

## ⚠️ Important Notes

1. **Mongo mode mein `pulseKey`** nahi change hoti sirf Mongo online/offline switch hone se — isliye polling interval alive rehta hai, Firebase wapas start nahi hota.
2. **Browser PouchDB** hamesha chalta hai (dono modes mein) — yeh sirf `isProvisional = true` orders ke liye hai jo abhi kisi server pe save nahi hue.
3. **Analytics page** ka apna alag fetch hai — woh `useOrderStore` se independent hai aur Mongo API directly call karta hai.
