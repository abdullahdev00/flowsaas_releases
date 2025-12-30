#!/bin/bash

# 🚀 ANTI-GRAVITY ULTIMATE DEPLOYER (v2.0)
# Purpose: Professional Multi-Tenant Deployment for Firebase

# --- 🛠 CONFIGURATION ---
CLIENT_PATH="clients/hafizsons"
# ------------------------

# Colors for better visibility
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
GREEN='\033[0;32m'
RED='\033[0;31m'
PURPLE='\033[0;35m'
GRAY='\033[0;30m'
NC='\033[0m' # No Color

echo -e "${CYAN}==============================================${NC}"
echo -e "${YELLOW}   🚀 ANTI-GRAVITY MULTI-TENANT DEPLOYER   ${NC}"
echo -e "${CYAN}==============================================${NC}"

# 1. Validation
if [ ! -d "$CLIENT_PATH" ]; then
    echo -e "${RED}❌ Error: Client folder '$CLIENT_PATH' not found!${NC}"
    exit 1
fi

envFile="$CLIENT_PATH/.env"
if [ ! -f "$envFile" ]; then
    echo -e "${RED}❌ Error: .env missing in $CLIENT_PATH${NC}"
    exit 1
fi

# 2. Extract Project Info
projectId=$(grep "VITE_FIREBASE_PROJECT_ID=" "$envFile" | cut -d'=' -f2 | tr -d '\r')
echo -e "${GREEN}📦 Firebase Project:${NC} $projectId"
echo -e "${GREEN}� Active Client:${NC} $CLIENT_PATH"

# 3. Hosting Setup (Smart Detection)
echo -e "\n${CYAN}🌐 HOSTING CONFIGURATION${NC}"
echo -e "${PURPLE}Tip: Ek project mein do sites (Customer & Admin) lazmi hain.${NC}"

# Guess Site IDs
suggestedAdmin="${projectId}-admin"

read -p "$(echo -e ${CYAN}"🔹 Enter Customer Site ID [Default: $projectId]: "${NC})" mainSite
mainSite=${mainSite:-$projectId}
mainSite=$(echo $mainSite | sed -e 's/https:\/\///' -e 's/.web.app//' -e 's/.firebaseapp.com//')

read -p "$(echo -e ${CYAN}"🔹 Enter Admin Site ID [Suggested: $suggestedAdmin]: "${NC})" adminSite
# If user wants admin but hits enter, we use suggestion. If they want to SKIP, they should know.
# Let's change logic: ask if they want to deploy admin.
read -p "$(echo -e ${CYAN}"❓ Do you want to deploy ADMIN app? (y/n) [Default: n]: "${NC})" deployAdmin
deployAdmin=${deployAdmin:-n}

if [[ "$deployAdmin" == "y" || "$deployAdmin" == "Y" ]]; then
    if [ -z "$adminSite" ]; then
        adminSite=$suggestedAdmin
    fi
    adminSite=$(echo $adminSite | sed -e 's/https:\/\///' -e 's/.web.app//' -e 's/.firebaseapp.com//')
    echo -e "${GREEN}✅ Admin will be deployed to:${NC} $adminSite.web.app"
else
    adminSite=""
    echo -e "${PURPLE}ℹ️ Skipping Admin deployment.${NC}"
fi

# 4. Synchronization Phase
echo -e "\n${YELLOW}🔄 PHASE 1: SYNCHRONIZATION${NC}"
# Force sync .env (Always overwrite)
cp -f "$envFile" "admin/.env" && echo -e "  - Admin .env synced"
cp -f "$envFile" "customer/.env" && echo -e "  - Customer .env synced"

# Sync Customer Branding
[ -f "$CLIENT_PATH/index.css" ] && cp "$CLIENT_PATH/index.css" "customer/src/index.css" && echo -e "  - Styles (CSS) synced"
[ -f "$CLIENT_PATH/restaurant.ts" ] && cp "$CLIENT_PATH/restaurant.ts" "customer/src/config/restaurant.ts" && echo -e "  - Config (TS) synced"

# Sync Public Assets
if [ -d "$CLIENT_PATH/public" ]; then
    cp -r "$CLIENT_PATH/public/." "customer/public/"
    cp -r "$CLIENT_PATH/public/." "admin/public/"
    echo -e "  - Public Assets (Logos/Icons) synced"
fi

# 5. Mapping Phase
echo -e "\n${YELLOW}🎯 PHASE 2: TARGET MAPPING${NC}"
cd customer
firebase target:clear hosting customer-app --project "$projectId" > /dev/null 2>&1
firebase target:apply hosting customer-app "$mainSite" --project "$projectId"
cd ..

if [ -n "$adminSite" ]; then
    cd admin
    firebase target:clear hosting admin-app --project "$projectId" > /dev/null 2>&1
    firebase target:apply hosting admin-app "$adminSite" --project "$projectId"
    cd ..
fi

# 6. Build Phase
echo -e "\n${YELLOW}🛠 PHASE 3: BUILDING APPLICATIONS${NC}"
echo -e "${CYAN}Building Customer App...${NC}"
cd customer && pnpm install --quiet && pnpm build && cd ..

if [ -n "$adminSite" ]; then
    echo -e "${CYAN}Building Admin App...${NC}"
    cd admin && pnpm install --quiet && pnpm build && cd ..
fi

# 7. Deployment Phase
echo -e "\n${YELLOW}🚀 PHASE 4: LIVE DEPLOYMENT${NC}"

# Always deploy Rules & Indexes first
echo -e "${CYAN}Deploying Firestore Rules & Indexes...${NC}"
cd admin
firebase deploy --only firestore:rules,firestore:indexes --project "$projectId"
cd ..

# Deploy Hosting
echo -e "${CYAN}Deploying Hosting Sites...${NC}"
if [ -n "$adminSite" ]; then
    # Deploy Customer
    echo -e "${PURPLE}  - Uploading Customer App...${NC}"
    cd customer
    firebase deploy --only hosting:customer-app --project "$projectId"
    cd ..
    
    # Deploy Admin
    echo -e "${PURPLE}  - Uploading Admin App...${NC}"
    cd admin
    firebase deploy --only hosting:admin-app --project "$projectId"
    cd ..
else
    # Deploy only customer
    echo -e "${PURPLE}  - Uploading Customer App...${NC}"
    cd customer
    firebase deploy --only hosting:customer-app --project "$projectId"
    cd ..
fi

echo -e "\n${GREEN}==============================================${NC}"
echo -e "${GREEN}   ✨ ALHUMDULLILAH! DEPLOYMENT COMPLETE    ${NC}"
echo -e "${GREEN}==============================================${NC}"
echo -e "Customer: https://$mainSite.web.app"
[ -n "$adminSite" ] && echo -e "Admin:    https://$adminSite.web.app"
echo -e "${CYAN}----------------------------------------------${NC}"

read -p "Press Enter to finish..."
