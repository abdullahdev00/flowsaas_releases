# 🛠️ TechDine Local Server Build Guide

Jab bhi aap `server.js` mein koi tabdeeli karein, toh installer (EXE) update karne ke liye ye steps follow karein.

## 1. Prerequisites
- **Node.js** installed hona chahiye.
- **Inno Setup Compiler** installed hona chahiye.

## 2. Step-by-Step Build Process

### Step A: Server Code ko Compile karein
Sab se pehlay terminal (PowerShell/CMD) open karein aur `local-server` directory mein ja kar ye command run karein:

```powershell
pnpm exec pkg server.js --target node18-win-x64 --output dist-setup/TechDineServer.exe
```
*Yeh command `server.js` ko ek Windows Executable (`.exe`) mein convert kar degi.*

### Step B: Setup Installer (EXE) Banayein
1. **Inno Setup Compiler** software ko open karein.
2. `File > Open` par jayein aur ye file select karein:
   `d:\hafizsons\local-server\dist-setup\installer-script.iss`
3. Upar menu mein **Build > Compile** par click karein (ya F9 dabayein).
4. Jab compilation khatam ho jaye, toh aap ki nayi **TechDine_Setup.exe** taiyar hogi.

## 3. Deployment
Nayi `TechDine_Setup.exe` file aap ko root folder mein mil jaye gi. Aap ise kisi bhi client machine par install kar sakte hain.

---
**Note:** Agar build mein koi error aaye toh `node_modules` check karein ke sab installed hain ya nahi (`pnpm install`).
