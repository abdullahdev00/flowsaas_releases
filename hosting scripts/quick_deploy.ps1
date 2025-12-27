# 🔥 Hafiz Sons - Quick Deployment Script
# This script builds and deploys both Admin and Customer applications to Firebase.

$ErrorActionPreference = "Stop"

Write-Host "`n🚀 Starting Full Deployment Process...`n" -ForegroundColor Cyan

# 1. Deploy Customer Application
Write-Host "📦 Step 1: Building & Deploying [CUSTOMER] App..." -ForegroundColor Yellow
Set-Location "customer"
pnpm install
pnpm build
firebase deploy --only hosting --project resturant-project-de4ec
Set-Location ".."

Write-Host "`n✅ Customer App Deployed Successfully!`n" -ForegroundColor Green

# 2. Deploy Admin Application
Write-Host "📦 Step 2: Building & Deploying [ADMIN] App..." -ForegroundColor Yellow
Set-Location "admin"
pnpm install
pnpm build
firebase deploy --only hosting --project resturant-project-de4ec
Set-Location ".."

Write-Host "`n✅ Admin App Deployed Successfully!" -ForegroundColor Green
Write-Host "`n✨ All systems are now live on Firebase. Alhumdullilah!`n" -ForegroundColor Cyan
