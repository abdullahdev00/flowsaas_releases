# firebase login:use [EMAIL_ADDRESS]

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
adminSiteId=$(grep "VITE_FIREBASE_ADMIN_SITE_ID=" "$envFile" | cut -d'=' -f2 | tr -d '\r')

echo -e "${GREEN}📦 Firebase Project:${NC} $projectId"
echo -e "${GREEN}📦 Admin Site ID:${NC} $adminSiteId"
echo -e "${GREEN}📍 Active Client:${NC} $CLIENT_PATH"

# 3. Deployment Mode Selection
echo -e "\n${CYAN}🎯 SELECT DEPLOYMENT MODE${NC}"
echo -e "1) ${YELLOW}Customer App Only${NC}"
echo -e "2) ${YELLOW}Admin App Only${NC}"
echo -e "3) ${YELLOW}Both (Full Suite)${NC}"
read -p "$(echo -e ${CYAN}"🔹 Choice [1-3, Default: 3]: "${NC})" deployChoice
deployChoice=${deployChoice:-3}

DEPLOY_CUSTOMER=false
DEPLOY_ADMIN=false

case $deployChoice in
    1) DEPLOY_CUSTOMER=true ;;
    2) DEPLOY_ADMIN=true ;;
    3) DEPLOY_CUSTOMER=true; DEPLOY_ADMIN=true ;;
    *) echo -e "${RED}Invalid choice. Exiting.${NC}"; exit 1 ;;
esac

# 4. Synchronization Phase
echo -e "\n${YELLOW}🔄 PHASE 1: SYNCHRONIZATION${NC}"
# Force sync .env (Always overwrite)
cp -f "$envFile" "admin/.env" && echo -e "  - Admin .env synced"
cp -f "$envFile" "customer/.env" && echo -e "  - Customer .env synced"

# Sync Customer Branding
if [[ "$DEPLOY_CUSTOMER" == true ]]; then
    [ -f "$CLIENT_PATH/index.css" ] && cp "$CLIENT_PATH/index.css" "customer/src/index.css" && echo -e "  - Styles (CSS) synced"
    [ -f "$CLIENT_PATH/restaurant.ts" ] && cp "$CLIENT_PATH/restaurant.ts" "customer/src/config/restaurant.ts" && echo -e "  - Config (TS) synced"
fi

# Sync Public Assets
if [ -d "$CLIENT_PATH/public" ]; then
    [[ "$DEPLOY_CUSTOMER" == true ]] && cp -r "$CLIENT_PATH/public/." "customer/public/"
    [[ "$DEPLOY_ADMIN" == true ]] && cp -r "$CLIENT_PATH/public/." "admin/public/"
    echo -e "  - Public Assets (Logos/Icons) synced"
fi

# 5. Mapping Phase
echo -e "\n${YELLOW}🎯 PHASE 2: TARGET MAPPING${NC}"
if [[ "$DEPLOY_CUSTOMER" == true ]]; then
    echo -e "  - Mapping Customer App to: $projectId"
    cd customer
    firebase target:clear hosting customer-app --project "$projectId" > /dev/null 2>&1
    firebase target:apply hosting customer-app "$projectId" --project "$projectId"
    cd ..
fi

if [[ "$DEPLOY_ADMIN" == true ]]; then
    echo -e "  - Mapping Admin App to: $adminSiteId"
    cd admin
    firebase target:clear hosting admin-app --project "$projectId" > /dev/null 2>&1
    firebase target:apply hosting admin-app "$adminSiteId" --project "$projectId"
    cd ..
fi

# 6. Build Phase
echo -e "\n${YELLOW}🛠 PHASE 3: BUILDING APPLICATIONS${NC}"
if [[ "$DEPLOY_CUSTOMER" == true ]]; then
    echo -e "${CYAN}Building Customer App...${NC}"
    (cd customer && pnpm install --quiet && pnpm build) || { echo -e "${RED}❌ Customer Build Failed!${NC}"; exit 1; }
fi

if [[ "$DEPLOY_ADMIN" == true ]]; then
    echo -e "${CYAN}Building Admin App...${NC}"
    (cd admin && pnpm install --quiet && pnpm build) || { echo -e "${RED}❌ Admin Build Failed!${NC}"; exit 1; }
fi

# 7. Deployment Phase
echo -e "\n${YELLOW}🚀 PHASE 4: LIVE DEPLOYMENT${NC}"

# Always deploy Rules & Indexes if Admin is involved
if [[ "$DEPLOY_ADMIN" == true ]]; then
    echo -e "${CYAN}Deploying Firestore Rules & Indexes...${NC}"
    (cd admin && firebase deploy --only firestore:rules,firestore:indexes --project "$projectId")
fi

# Deploy Hosting
echo -e "${CYAN}Deploying Hosting Sites...${NC}"

if [[ "$DEPLOY_CUSTOMER" == true ]]; then
    echo -e "${PURPLE}  - Uploading Customer App...${NC}"
    (cd customer && firebase deploy --only hosting:customer-app --project "$projectId")
fi

if [[ "$DEPLOY_ADMIN" == true ]]; then
    echo -e "${PURPLE}  - Uploading Admin App...${NC}"
    (cd admin && firebase deploy --only hosting:admin-app --project "$projectId")
fi

echo -e "\n${GREEN}==============================================${NC}"
echo -e "${GREEN}   ✨ ALHUMDULLILAH! DEPLOYMENT COMPLETE    ${NC}"
echo -e "${GREEN}==============================================${NC}"
[[ "$DEPLOY_CUSTOMER" == true ]] && echo -e "Customer: https://$projectId.web.app"
[[ "$DEPLOY_ADMIN" == true ]] && echo -e "Admin:    https://$adminSiteId.web.app"
echo -e "${CYAN}----------------------------------------------${NC}"

read -p "Press Enter to finish..."
