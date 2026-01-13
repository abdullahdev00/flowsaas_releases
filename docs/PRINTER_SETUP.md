# 🖨️ Thermal Printer Setup Guide (XP-80C & Others)

Agar aapka printer USB cable se connect ha aur Chrome mein **"Access Denied"** ya **"No devices found"** aa raha ha, to iska matlab ha ke Windows ka default driver Chrome ko printer istemal karne nahi de raha.

Is masle ko hal karne ke liye 2 raste hain:

---

## 1️⃣ Method 1: Virtual COM Port (Highly Recommended)
Ye POS systems ke liye sab se behtar aur stable rasta ha. Is tareeke mein aapka USB printer Windows mein ek **COM Port** (Serial Port) ban jata ha.

### Steps:
1.  **Download Driver:** Apne printer manufacturer ki website par jayein (e.g., Xprinter) aur waha se **"USB Virtual COM Driver"** ya **"USB Serial Driver"** download karein.
2.  **Install Driver:** Driver install karne ke baad printer ki USB cable un-plug kar ke dobara lagayein.
3.  **Check COM Port:**
    *   Windows ke **Device Manager** mein jayein.
    *   Waha **"Ports (COM & LPT)"** ka section dekhen.
    *   Waha aapko apna printer nazar aayega (e.g., `USB-SERIAL CH340 (COM3)` ya `Xprinter Virtual COM`).
    *   **Note kar len** ke wo kaunsa COM number ha (e.g., COM3).
4.  **Connect in App:**
    *   Admin App mein **Print Protocol** kholein.
    *   **"Serial / COM Port"** par click karein.
    *   Chrome ke popup mein wahi COM port select karein jo Device Manager mein dekha tha.
    *   **Done!** Ab aapka printer silent printing karega.

---

## 2️⃣ Method 2: Zadig / WinUSB (Shortcut Method)
Agar aap manufacturer se driver nahi dhoond pa rahe, to ye shortcut tareeka ha. Ye Windows ka default driver hata kar Chrome ko direct ijazat de deta ha.

### Steps:
1.  **Download Zadig:** [zadig.akeo.ie](https://zadig.akeo.ie/) par jayein aur Zadig tool download karein.
2.  **Open Zadig:** Ise run karein (Administrator mode zarori nahi lekin behtar ha).
3.  **Find Printer:**
    *   Menu mein **Options** -> **List All Devices** par click karein.
    *   Dropdown mein se apna printer select karein (e.g., `USB Printing Support` ya `XP-80`).
4.  **Change Driver:**
    *   Darmayan mein haari (green) arrow ke right side par **"WinUSB"** select karein.
    *   Bada button **"Replace Driver"** dabayein.
    *   Installation mein 1-2 minute lag sakte hain, intezar karein.
5.  **Connect in App:**
    *   Admin App mein jayein aur **"Direct USB (Experimental)"** par click karein.
    *   Ab Chrome ka popup aapko saaf "USB Printer" dikhaye ga, usse select kar ke connect kar den.

> ⚠️ **Warning:** Zadig method use karne ke baad aapka printer normal apps (like Word/Notepad) mein show hona band ho jayega. Sirf TechDine Admin App mein chalega.

---

## 🛠️ Troubleshooting (Agar phir bhi na chale)

*   **Printer Busy:** Agar message aaye ke printer busy ha, to check karein ke koi purana print process to nahi phansa hua (Windows Print Queue check karein).
*   **Browser:** Hamesha **Google Chrome** ya **Microsoft Edge** use karein. Firefox ya Safari WebUSB support nahi karte.
*   **Cables:** Koshish karein ke printer laptop ki direct USB port mein laga ho (USB Hub use na karein).

Alhumdulillah, ye steps follow karne ke baad aapka professional silent printing setup tayyar ho jaye ga!
