# 🎓 Admin Panel Mastery: Tutorial Series
*Technical training scripts to teach restaurant staff and owners how to operate the ecosystem.*

---

## 📚 Lecture 1: Dashboard Deep Dive (Live Monitoring)
**Goal:** Understand real-time restaurant performance metrics.

### 📝 Full Script (Copy-Paste)
"Hi there! Aaj hum dekhenge ke restaurant ke 'Brain' yani **Dashboard** ko kaise analyze karte hain. Ye page aapko live btata hai ke aapka business is waqt kaisa perform kar raha hai. Sab se pehle upar nazar aate hain 4 main cards. **24h Revenue** mein aap pichle 24 ghanto ki kamai dekh sakte hain, trend ke sath. **Unprocessed** card un orders ka btate hain jo abhi tak accept nahi huve. **24h Volume** total orders ki tadad dikhata hai, aur **Active Now** aapko btata hai ke is waqt kitchen ya delivery mein kitne orders process ho rahe hain. Niche **Recent Orders** ka table hai yahan se aap har naye order ki ID, customer name, order ki total amount, aur uska current status live monitor kar sakte hain. Yahan side pe **Quick Shortcuts** bhi diye gaye hain jis se aap aik click mein Menu, Orders, ya Reports tak pahonch sakte hain. Right side pe **Sales Velocity** chart aapko batata hai ke din ke har ghante mein sales ka trend kya hai, jis se aap apne peak hours aur rush ka andaza asani se laga sakte hain. Sab se niche aapko **Top Performing Items** nazar aate hain, jo btate hain ke pichle 24 ghanto mein aapke kaunse items sab se zyada 'Solid Units' mein sell huve hain. Dashboard sirf numbers nahi, aapka live action control center hai."

### 🎬 Visual Steps
| Section | Action |
| :--- | :--- |
| **Intro** | Screen recording showing the Dashboard loading with its pulse animation. |
| **Key Stats** | Mouse cursor circling the Revenue, Unprocessed, Volume, and Active Now cards. |
| **Orders** | Scrolling through the Recent Orders table, highlighting 'Method', 'Amount' and 'Status'. |
| **Chart** | Highlighting the hourly bars in the Sales Velocity chart. |

---

## 📚 Lecture 2: POS Masterclass (Ultimate Terminal Guide)
**Goal:** Master the POS interface from header settings to final checkout, active orders, and advanced printing.

### 📝 Full Script (Copy-Paste)
"Hi there! Aaj hum restaurant ke core system **POS Terminal** ka mukammal tour karenge. Hum start karenge bilkul top yani **POS Header** se. Header mein aapko main Search bar milta hai jahan se aap poore menu mein se koi bhi item foran search kar sakte hain. Aik aur behtareen feature **Speech-to-Text** ka hai—bas mic icon par click karen aur item ka naam bol kr search kryn. Sath hi Keyboard Shortcut ka icon hai jahan se aap saari shortcut keys check kar sakte hain.

Ab aate hain **Station Config** par. Gear icon par click karte hi aap 'Default Order Type' set kar sakte hain jis sy ap ko bar bar order type change krny ki koi zaroorat nai, aur ye control kar sakte hain ke Dine-in ke liye 'Table Selection' lazmi hogi ya nahi. Aap naye orders ka default 'Payment Status' bhi yahan se 'Paid' ya 'Unpaid' set kar sakte hain. UI ko clean rakhne ke liye aap Header aur category bar ko hide kr skty hain. 

Input fields ko hide karne ke liye is icon par click kar sakte hain aur 'Full Screen Mode' bhi yahan se on kar sakte hain jo choti screens ke liye kaafi acha option hai. 

Header mein **Active Orders** ka button hai. Yaad rahe ke yahan sirf wo orders show honge jo usi staff member ne punch kiye hain, aur sirf wahi orders nazar aayenge jo abhi 'Processing' ya 'Ready' status mein hain—taaki purane aur completed orders aapka screen mess na karein.

**Product Selection** mein aap products ko Card ya List view mein switch kar sakte hain. System stock limits ka sakhti se khayal rakhta hai aur variants (jaise size) ka popup show hone par size select kar sakte hain.

Ab baat karte hain **Print Protocol** ki, jo cart ke paas maujood settings icon se khulta hai. Yahan aap 'Global Automation Rules' set kar sakte hain. Aap decide kar sakte hain ke kis order type (Dine-in, Pickup, Delivery) par 'Customer Slip' auto-print ho, aur kis par 'K.O.T' yani Kitchen Ticket nikle. Is mein 'Update Protocol' ka bhi option hai ke agar koi purana order edit ho, toh update par click karne par receipt print ho ya nahi. Niche Hardware section mein aap Serial/COM port ya Direct USB connect kar ke print dialog box ko skip kar sakte hain taaki slip direct bahar aaye. 

**Payment aur Wallet Control** ke mutabiq, paid orders staff ke personal wallet mein store hote hain jo sirf **Superadmin** clear kar sakta hai. Last mein, **Staff Permissions** ke zarye aap specific categories aur order types restrict kar sakte hain taaki staff ko sirf wahi menu aur order type nazar aaye jiski use ijazat hai."

### 🎬 Visual Steps
| Section | Action |
| :--- | :--- |
| **Header** | Click Mic 🎙️ and show Search. Open Keyboard Shortcuts modal. |
| **Config** | Click Gear ⚙️. Show Default Order Type and Table Required toggle. |
| **UI Toggles** | Toggle 'Hide Header' and 'Hide Categories'. Click icon to hide Input fields. |
| **Full Screen** | Enable Full Screen mode. |
| **Active Orders** | Click Active Button and explain staff-specific filtering. |
| **Selection** | Switch Card/List view. Click item for Variant popup. |
| **Print Protocol** | Open Print Settings. Show Automation rules and 'Update re-print' toggle. |
| **Wallet** | Highlight Paid/Unpaid in cart summary. |

---

## 📚 Lecture 3: Menu & Category Mastery (Professional Menu Management)
**Goal:** Master the art of organizing categories, adding items, and monitoring live performance.

### 📝 Full Script (Copy-Paste)
"Hi there! Aaj hum restaurant management ke sab se dilchasp hissay ki taraf chalte hain yani **Menu Management**. Yahan se aap apne restaurant ke poore menu aur categories ko asani se organize aur control kar sakte hain. Page ke top par aapko total items, categories, aur kitne items is waqt 'OFF' hain, uski summary nazar aati hai.

Pehle seekhte hain **Category Management**. Agar aapne koi naye food ki type shamil karni hai, toh bas **'+ NEW CATEGORY'** button par click karen. Aik pop-up open ho jayega jahan aap Category ka Naam likhenge aur uska **'Display Order'** set karenge. Hover kar ke aap categories ko edit ya delete bhi kar sakte hain.

Ab aate hain **Items** add karne par. Bas **'Add Menu Item'** par click karen, naam likhen, category select karen aur aik achi si 'Description' likhen. Image link paste karne ke baad, sab se important part hai: **Inventory Operational Strategy**. Humne aapko teen tarah ki strategies di hain:
1. **No Tracking:** Unlimited items ke liye.
2. **Limited Stock:** Stock zero hone par item khud-ba-khud 'Unavailable' ho jayega.
3. **Recipe Mode:** Aik aik ingredient raw-material inventory se deduct hoga.
Aap aik hi item ke mukhtalif **Variants** bhi add kar sakte hain, jaise ke Small ya Medium, jin ki alag price aur stock tracking hoti hai.

Menu management mein har item card apne aap mein aik mini-dashboard hai. Yahan se aap na sirf item ko **'LIVE'** ya **'OFF'** kar sakte hain, balkay us ki performance ko deeply analyze bhi kar sakte hain. Card ke niche maujood **Analytics (Chart icon)** par click karte hi aik detailed modal open hoga. Agar aapka item 'Limited Stock' par chal raha hai, toh system aapko uska mukammal breakdown dikhayega—yani total kitna stock tha, kitna use ho chuka hai, aur ab kitna baki hai.

Lekin agar aap aik hi screen par poore menu ki inventory aur profit health dekhna chahte hain, toh top right par maujood **'Analytics Mode'** toggle ko 'ON' kar dein. Is mode mein pura menu aik advanced list view mein tabdeel ho jata hai. Yahan aapko har item ki Category, Variants, aur **'Financial Analysis'** (Profit range) aik sath nazar aate hain. Jo items **'Recipe Based'** hain, un ke samne un ke ingredients ki live details show ho rahi hoti hain. 'Inventory & Recipe Analysis' column mein aap variant-wise stock health bars dekh sakte hain—yani Small ke kitne units baki hain aur Medium ke kitne. Ye birds-eye view aapko poora menu analyze karne mein sirf chand seconds deta hai.

Har card ya row par aapko transparent **Profit Labels** nazar aate hain. System aapko item ki 'Total Price' ke sath sath us par hone wala **'Net Profit'** bhi live dikhata hai. Ye advanced insights aapko behtar business decisions lene aur apne menu ko mazeed profitable banane mein madad deti hain!"

### 🎬 Visual Steps
| Section | Action |
| :--- | :--- |
| **Categories** | Click '+ NEW CATEGORY', fill form, and show hover Edit/Delete icons on pills. |
| **Item Form** | Click 'Add Menu Item'. Cycle through Stock Strategies and Variants. |
| **Detailed Modal** | Click the Chart icon 📊 on a card to show individual stock health modal. |
| **Analytics Mode** | Toggle the 'Analytics Mode' switch at the top right. |
| **Analysis Columns** | Mouse over 'Financial Analysis' (Profits) and 'Inventory Analysis' (Health Bars). |
| **Recipe Details** | Show the 'RECIPE BASED' badge and ingredients list in the analytics row. |
| **Variant Stats** | Highlight the 'SMALL' / 'MEDIUM' stock count breakdown inside the row. |
| **Live Update** | Show 'Unavailable' badge appearing automatically when stock is zero. |




## 📚 Lecture 4: Kitchen Display System (KDS)
**Goal:** Show how the kitchen staff handles incoming orders.

### 📝 Full Script (Copy-Paste)
"Kitchen staff ke paas digital screens hoti hain jahan sirf **Kitchen View** display hota hai. Jaise hi counter se ya online order receive hota hai, wo yahan foran aik card ki surat mein nazar aa jata hai. Chef ko pata hota hai ke kaunsa order kab aya aur use kitni dair mein tayyar karna hai. Jaise hi dish tayyar ho jaye, Chef 'Complete' ya 'Ready' button par click karta hai. Isse counter staff aur delivery rider ko notification chali jati hai ke order pick-up ke liye tayyar hai. Paper chits ka zamana khatam, ab sab kuch digital aur fast hai."

### 🎬 Visual Steps
| Section | Action |
| :--- | :--- |
| **Live View** | Showing new orders popping up on the Kitchen screen. |
| **Action** | Clicking "Complete" on an order and showing the status change. |

---

## 📚 Lecture 5: Daily Reports & Settlements
**Goal:** How to close the day and settle accounts.

### 📝 Full Script (Copy-Paste)
"Din khatam hone par aap **Reports** section mein ja kar pure din ki detailed sales report dekh sakte hain. Aap ye jaan sakte hain ke cash kitna collect huve aur online orders kitne thay. Sath hi, riders ke hisab-kitab ke liye 'Settlements' ka feature use karen. Kis rider ne kitna cash jama karwaya aur kiske kitne delivery charges bante hain, system sab kuch khud calculate karta hai. Bas 'Settle All' par click karen aur aapka hisab be-baaq! Zero stress aur 100% accuracy ke sath apna business manage karen."

### 🎬 Visual Steps
| Section | Action |
| :--- | :--- |
| **Reports** | Opening the Analytics/Reports page and showing daily totals. |
| **Settlement** | Showing the Staff/Rider ledger and clicking "Settle". |

---

