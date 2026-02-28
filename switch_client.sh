#!/bin/bash

# 🎨 CUSTOMER CLIENT SWITCHER (Git Bash Version)
# Purpose: Switches the Customer App configuration between different clients

echo -e "\033[0;36m==============================================\033[0m"
echo -e "\033[1;33m   CUSTOMER CLIENT SWITCHER v1.0   \033[0m"
echo -e "\033[0;36m==============================================\033[0m"

# 1. Get Client ID (Interactive Selection)
echo -e "\033[0;36m🔍 Scanning 'clients' directory...\033[0m"

# Get all subdirectories in clients/
AVAILABLE_CLIENTS=($(ls -d clients/*/ 2>/dev/null | cut -f2 -d'/'))

if [ ${#AVAILABLE_CLIENTS[@]} -eq 0 ]; then
    echo -e "\033[0;31m❌ Error: No clients found in 'clients/' directory!\033[0m"
    exit 1
fi

echo -e "\n\033[1;33m📋 AVAILABLE CLIENTS:\033[0m"
for i in "${!AVAILABLE_CLIENTS[@]}"; do
    echo -e "$((i+1))) \033[0;36m${AVAILABLE_CLIENTS[$i]}\033[0m"
done

read -p "$(echo -e "\033[1;33m\n🔹 Select client number: \033[0m")" choice

# Validate index
idx=$((choice-1))
if [ "$idx" -ge 0 ] && [ "$idx" -lt "${#AVAILABLE_CLIENTS[@]}" ]; then
    clientId="${AVAILABLE_CLIENTS[$idx]}"
else
    echo -e "\033[0;31m❌ Error: Invalid selection '$choice'.\033[0m"
    exit 1
fi

clientDir="clients/$clientId"

# 2. Verify Directory (Redundant but safe)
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
