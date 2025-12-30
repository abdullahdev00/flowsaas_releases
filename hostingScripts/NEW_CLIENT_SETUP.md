# 🚀 Multi-Client Deployment Guide (Hinglish)

Agar aap ko yehi same project kisi naye client ya naye Firebase project par setup karna hai, to ye **Step-by-Step** guide follow karein.

---

### Step 1: Create New Firebase Project
Pehle Firebase Console par ja kar naya project banayein.
1. [Firebase Console](https://console.firebase.google.com/) par jayein or **Add Project** karein.
2. **Build** menu mein ja kar ye 3 cheezain enable karein:
   - **Authentication:** Email/Password aur Phone Method ko enable karein.
   - **Firestore Database:** Create karein or "Production Mode" select karein.
   - **Storage:** Agar images use karni hain to enable karein (Blaze plan required for uploads).

---

### Step 2: Update Environment Variables (.env)
Code change karne ki zaroorat nahi hai, bas naya `.env` file banayein:
1. `admin` or `customer` dono folders mein `.env` file open karein.
2. Naye project ki **Firebase Config Keys** wahan paste karein:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - etc.

---

### Step 3: Firebase CLI Login & Switch
Terminal (Powershell/CMD) mein ye commands chalayein:
1. `firebase login` (Naye account se login karein agar zarurat ho).
2. `firebase use --add` (Naya project select karein aur usay ko 'default' name de dein).

---

### Step 4: Deploy Rules & Indexes (Most Important)
Naye project ka database bilkul khali hoga. Security rules aur indexes bhejne ke liye:
`cd admin` folder mein jayein or ye command chalayein:
```bash
firebase deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID
```
*Is se saaray rules (jo hum ne aaj set kiye hain) aur search indexes naye project par chale jayenge.*

---

### Step 5: Master Admin Create Karna (Manual)
App install hone ke baad koi bhi Admin nahi hoga. Pehla admin hamesha manual banana parta hai:
1. Apne naye email se app mein register/login karein.
2. Firebase Console mein jayein aur **`admins`** naam ki collection banayein.
3. Document ID mein apna **Email ID** likhein.
4. Document ke andar ye fields add karein:
   - `role: "superadmin"` (String)
   - `isActive: true` (Boolean)

---

### Step 6: Initial Discovery Data (Optional)
Agar aap chahte hain k menu blank na ho, to `categories` or `products` ka sample data manually ya Admin Panel se add karna shuru karein.

---

### 💡 Pro Tips:
- **Hosting:** Agar hosting bhi change karni hai to `firebase deploy --only hosting` chalayein.
- **Images:** Yaad rahe k agar images Pinterest wagera ki hain to wo naye project par bhi khud hi load ho jayengi, unhein upload karne ki zaroorat nahi.

**Alhumdullilah!** Aap ka naya set-up tayyar ho jayega.
