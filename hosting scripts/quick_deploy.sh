#!/bin/bash

# 🔥 Hafiz Sons - Quick Deployment Script
# This script builds and deploys both Admin and Customer applications to Firebase.

set -e

echo -e "\n\033[0;36m🚀 Starting Full Deployment Process...\033[0m\n"

# 1. Deploy Customer Application
echo -e "\033[0;33m📦 Step 1: Building & Deploying [CUSTOMER] App...\033[0m"
cd ..
cd customer
pnpm install
pnpm build
firebase deploy --only hosting --project resturant-project-de4ec
cd ..

echo -e "\n\033[0;32m✅ Customer App Deployed Successfully!\033[0m\n"

# 2. Deploy Admin Application
echo -e "\033[0;33m📦 Step 2: Building & Deploying [ADMIN] App...\033[0m"
cd ..
cd admin
pnpm install
pnpm build
firebase deploy --only hosting --project resturant-project-de4ec
cd ..

echo -e "\n\033[0;32m✅ Admin App Deployed Successfully!\033[0m"
echo -e "\n\033[0;36m✨ All systems are now live on Firebase. Alhumdullilah!\033[0m\n"
