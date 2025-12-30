#!/bin/bash

# 🎨 CUSTOMER CLIENT SWITCHER (Git Bash Version)
# Purpose: Switches the Customer App configuration between different clients

echo -e "\033[0;36m==============================================\033[0m"
echo -e "\033[1;33m   CUSTOMER CLIENT SWITCHER v1.0   \033[0m"
echo -e "\033[0;36m==============================================\033[0m"

# 1. Get Client ID
read -p "🔹 Enter Client ID (e.g., hafizsons, foodlab): " clientId

if [ -z "$clientId" ]; then
    echo -e "\033[0;31m❌ Error: Client ID is required!\033[0m"
    exit 1
fi

clientDir="clients/$clientId"

# 2. Verify Directory
if [ ! -d "$clientDir" ]; then
    echo -e "\033[0;31m❌ Error: Client directory '$clientDir' not found!\033[0m"
    exit 1
fi

echo -e "\033[0;32m🔄 Switching to: $clientId\033[0m"

# 3. Define Paths
destCustomerEnv="customer/.env"
destAdminEnv="admin/.env"
destCss="customer/src/index.css"
destConfig="customer/src/config/restaurant.ts"

# 4. Execute Sync
echo -e "\033[0;30m----------------------------------------------\033[0m"

# .env Sync
if [ -f "$clientDir/.env" ]; then
    cp "$clientDir/.env" "$destCustomerEnv"
    cp "$clientDir/.env" "$destAdminEnv"
    echo -e "\033[0;32m✅ .env synced to both apps (Firebase Credentials)\033[0m"
else
    echo -e "\033[0;33m⚠️ Warning: .env not found in $clientDir\033[0m"
fi

# index.css Sync
if [ -f "$clientDir/index.css" ]; then
    cp "$clientDir/index.css" "$destCss"
    echo -e "\033[0;32m✅ index.css synced (Branding & Colors)\033[0m"
else
    echo -e "\033[0;33m⚠️ Warning: index.css not found in $clientDir\033[0m"
fi

# restaurant.ts Sync
if [ -f "$clientDir/restaurant.ts" ]; then
    cp "$clientDir/restaurant.ts" "$destConfig"
    echo -e "\033[0;32m✅ restaurant.ts synced (Shop Metadata)\033[0m"
else
    echo -e "\033[0;33m⚠️ Warning: restaurant.ts not found in $clientDir\033[0m"
fi

# Public Assets Sync (Logos, PWA, Favicon)
if [ -d "$clientDir/public" ]; then
    cp -r "$clientDir/public/." "customer/public/"
    cp -r "$clientDir/public/." "admin/public/"
    echo -e "\033[0;32m✅ Public assets synced to both apps (Logos/PWA Icons)\033[0m"
else
    echo -e "\033[0;33m⚠️ Warning: public folder not found in $clientDir\033[0m"
fi

echo -e "\033[0;30m----------------------------------------------\033[0m"
echo -e "\033[1;32m✨ ALHUMDULLILAH! Client switched successfully.\033[0m"
echo -e "\033[0;36m💡 Now you can run 'npm run dev' inside the customer folder.\033[0m"

read -p "Press enter to exit..."
