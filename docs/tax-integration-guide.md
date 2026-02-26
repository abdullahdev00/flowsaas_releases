# FBR aur PRA Integration Guide 🇵🇰

Yeh document hamare software ko **FBR (Federal Board of Revenue)** aur **PRA (Punjab Revenue Authority)** ke saath link karne ke poore tareeqay ko samajhata hai.

---

## 1. Yeh kaam kaise karega? (How it works)

Pakistan mein restaurants ke liye tax authorities ke saath real-time data share karna zaroori hai.
- **FBR (Point of Sale - POS):** Yeh poore Pakistan ke Tier-1 retailers ke liye hai.
- **PRA (RIMS):** Yeh Punjab ke restaurants ke liye Punjab Sales Tax (PST) ki monitoring hai.

### Workflow:
1. **Order Complete:** Jab POS par order 'Completed' hota hai, hamara system background mein ek API call karta hai.
2. **Data Transmission:** Invoice ki details (Items, Prices, Tax) authority ke server par bheji jati hain.
3. **Response:** Authority ek 16-digit **Invoice Number (IRN)** aur **QR Data** wapas bhejti hai.
4. **Printing:** Yeh IRN aur QR code thermal receipt par print hota hai taake customer ise verify kar sake.

---

## 2. Hamein kya karna hai? (Our Action Plan)

### 👨‍💻 Developer (Hamari) Zimmedari:
- **API Service Banana:** FBR aur PRA ke endpoints ke liye alag alag integration modules likhna.
- **Tax Calculation:** Authority ke rules ke mutabiq items par GST ya PST calculate karna.
- **Feature Toggle (Zaroori):** Hamare rules ke mutabiq, ise `clientConfig` mein `isFbrEnabled` ya `isPraEnabled` ke toggle se control karna hai.
- **Receipt Updates:** `ThermalReceipt.tsx` mein QR code aur FBR logo dikhane ki space banana.
- **Offline Handling:** Agar internet na ho, to orders ko queue mein rakhna aur baad mein sync karna.

### 🏪 Client (Restaurant Owner) ki Zimmedari:
- **Registration:** Unhe FBR ya PRA ke portal par apna restaurant register karwana hoga.
- **Credentials:** Hamein **POS ID**, **License Key**, aur **Token** provide karna hoga jo hum admin settings mein dalenge.

---

## 3. Testing kaise karni hai? (Testing Strategy)

Testing ke liye hum yeh stages follow karenge:

### Stage 1: Sandbox Mode
- FBR aur PRA testing ke liye "Sandbox" URLs dete hain. 
- Hum dummy data bhej kar check karenge ke Response mein success code aur IRN mil raha hai ya nah

### Stage 2: Local Mocking
- Developer mode mein hum ek `MockService` banayenge jo asli API ko call nahi karegi balkay ek fake invoice generate karegi.
- Isse hum check kar sakte hain ke Receipt ka layout sahi hai ya nahi.

### Testing Check-list:
- [ ] Kya bill ka total aur tax amount exact match kar raha hai?
- [ ] Kya discount ke baad wala price sync ho raha hai?
- [ ] Kya receipt par QR code scan ho raha hai?
- [ ] Kya internet disconnect hone par system crash to nahi ho raha?

---

## 🛑 Technical Note
Hamesha yeh check lagana lazmi hai:
```typescript
if (config.features.fbr_enabled) {
  // Sync logic here
}
```

**Alhumdullilah, yeh integration hamare POS ko mazeed professional aur legal banayegi.**
