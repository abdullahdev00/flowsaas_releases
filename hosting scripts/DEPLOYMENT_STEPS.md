command to run the script:
bash "hosting scripts/quick_deploy.sh"
powershell "hosting scripts/quick_deploy.ps1"


# 🚀 Step-by-Step Firebase Deployment Guide

Follow these exact commands to deploy your Customer and Admin applications to Firebase.

---

## 🛠 1. Local Setup (One-time)
Before deploying, make sure you are logged in:
```powershell
firebase login
```

---

## 💻 2. Deploying the Customer App
Navigate to the customer directory, build, and deploy.

### Step 2.1: Go to Customer Folder
```powershell
cd customer
```

### Step 2.2: Install & Build
```powershell
pnpm install
pnpm run build
```

### Step 2.3: Deploy to Firebase
```powershell
firebase deploy --only hosting --project resturant-project-de4ec
```

---

## 👑 3. Deploying the Admin POS
Navigate to the admin directory, build, and deploy to its specific site.

### Step 3.1: Go to Admin Folder (from root)
```powershell
cd ../admin
```

### Step 3.2: Install & Build
```powershell
npm install
npm run build
```

### Step 3.3: Deploy to Firebase
```powershell
firebase deploy --only hosting --project resturant-project-de4ec
```

---

## 🔄 4. Useful Maintenance Commands

### List all Firebase Projects
```powershell
firebase projects:list
```

### Check Hosting Status/URLs
```powershell
firebase hosting:sites:list --project resturant-project-de4ec
```

### Clear Cache & Re-deploy (If changes don't show)
1. Run `npm run build` again.
2. Run `firebase deploy --only hosting --project resturant-project-de4ec`

---
**Alhumdullilah! Your apps are now live.**
