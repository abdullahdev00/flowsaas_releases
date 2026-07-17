#!/bin/bash

# 🚀 ANTI-GRAVITY MASS DEPLOYER (v1.0)
# Purpose: Deploy the same codebase to multiple client environments (Multi-Tenant)

# Colors for better visibility
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
GREEN='\033[0;32m'
RED='\033[0;31m'
PURPLE='\033[0;35m'
NC='\033[0m' # No Color

# Increase Node memory limit to prevent JavaScript heap out of memory crashes during build
export NODE_OPTIONS="--max-old-space-size=4096"

echo -e "${CYAN}==============================================${NC}"
echo -e "${YELLOW}   🚀 ANTI-GRAVITY MASS DEPLOYER (V1.0)   ${NC}"
echo -e "${CYAN}==============================================${NC}"

# Check if clients are provided via arguments
if [ $# -gt 0 ]; then
    CLIENTS=("$@")
else
    # --- 🔎 INTERACTIVE CLIENT SELECTION ---
    echo -e "${CYAN}🔍 Scanning 'clients' directory...${NC}"
    
    # Get all subdirectories in clients/
    AVAILABLE_CLIENTS=($(ls -d clients/*/ 2>/dev/null | cut -f2 -d'/'))
    
    if [ ${#AVAILABLE_CLIENTS[@]} -eq 0 ]; then
        echo -e "${RED}❌ Error: No clients found in 'clients/' directory!${NC}"
        exit 1
    fi

    echo -e "\n${YELLOW}📋 AVAILABLE CLIENTS:${NC}"
    for i in "${!AVAILABLE_CLIENTS[@]}"; do
        echo -e "$((i+1))) ${CYAN}${AVAILABLE_CLIENTS[$i]}${NC}"
    done
    echo -e "a) ${GREEN}ALL CLIENTS${NC}"

    echo -ne "${YELLOW}\n🔹 Select clients (e.g., '1 3' or 'a' for all): ${NC}"
    read -r clientChoice

    if [[ "$clientChoice" == "a" ]]; then
        CLIENTS=("${AVAILABLE_CLIENTS[@]}")
    else
        CLIENTS=()
        for choice in $clientChoice; do
            # Validate index
            idx=$((choice-1))
            if [ "$idx" -ge 0 ] && [ "$idx" -lt "${#AVAILABLE_CLIENTS[@]}" ]; then
                CLIENTS+=("${AVAILABLE_CLIENTS[$idx]}")
            else
                echo -e "${RED}⚠️ Warning: Invalid selection '$choice' ignored.${NC}"
            fi
        done
    fi

    if [ ${#CLIENTS[@]} -eq 0 ]; then
        echo -e "${RED}❌ Error: No valid clients selected. Exiting.${NC}"
        exit 1
    fi
fi

# 1. Deployment Mode Selection (Universal for this batch)
echo -e "\n${CYAN}🎯 SELECT DEPLOYMENT MODE FOR THIS BATCH${NC}"
echo -e "1) ${YELLOW}Customer App Only${NC}"
echo -e "2) ${YELLOW}Admin App Only${NC}"
echo -e "3) ${YELLOW}Both (Full Suite)${NC}"
echo -ne "${CYAN}🔹 Choice [1-3, Default: 3]: ${NC}"
read -r deployChoice
deployChoice=${deployChoice:-3}

DEPLOY_CUSTOMER=false
DEPLOY_ADMIN=false

case $deployChoice in
    1) DEPLOY_CUSTOMER=true ;;
    2) DEPLOY_ADMIN=true ;;
    3) DEPLOY_CUSTOMER=true; DEPLOY_ADMIN=true ;;
    *) echo -e "${RED}Invalid choice. Exiting.${NC}"; exit 1 ;;
esac

echo -e "\n${PURPLE}📦 TARGET CLIENTS:${NC} ${CLIENTS[*]}"
echo -e "${PURPLE}----------------------------------------------${NC}"

# Main Loop
for CLIENT_NAME in "${CLIENTS[@]}"; do
    CLIENT_PATH="clients/$CLIENT_NAME"
    
    echo -e "\n${GREEN}🚀 STARTING DEPLOYMENT FOR: ${YELLOW}$CLIENT_NAME${NC}"
    echo -e "${GREEN}----------------------------------------------${NC}"

    # A. Validation
    if [ ! -d "$CLIENT_PATH" ]; then
        echo -e "${RED}  ❌ Skip: Client folder '$CLIENT_PATH' not found!${NC}"
        continue
    fi

    envFile="$CLIENT_PATH/.env"
    if [ ! -f "$envFile" ]; then
        echo -e "${RED}  ❌ Skip: .env missing in $CLIENT_PATH${NC}"
        continue
    fi

    # B. Extract Project Info
    projectId=$(grep "VITE_FIREBASE_PROJECT_ID=" "$envFile" | cut -d'=' -f2 | tr -d '\r')
    adminSiteId=$(grep "VITE_FIREBASE_ADMIN_SITE_ID=" "$envFile" | cut -d'=' -f2 | tr -d '\r')
    
    echo -e "  - Project: $projectId"
    echo -e "  - Admin Site: $adminSiteId"

    # C. Synchronization
    echo -e "${CYAN}  🔄 Syncing Assets...${NC}"
    cp -f "$envFile" "admin/.env"
    cp -f "$envFile" "customer/.env"
    
    if [[ "$DEPLOY_CUSTOMER" == true ]]; then
        [ -f "$CLIENT_PATH/index.css" ] && cp "$CLIENT_PATH/index.css" "customer/src/index.css"
        [ -f "$CLIENT_PATH/restaurant.ts" ] && cp "$CLIENT_PATH/restaurant.ts" "customer/src/config/restaurant.ts"
    fi
    
    if [ -d "$CLIENT_PATH/public" ]; then
        [[ "$DEPLOY_CUSTOMER" == true ]] && cp -r "$CLIENT_PATH/public/." "customer/public/"
        [[ "$DEPLOY_ADMIN" == true ]] && cp -r "$CLIENT_PATH/public/." "admin/public/"
    fi

    # D. Mapping
    echo -e "${CYAN}  🎯 Mapping Targets...${NC}"
    if [[ "$DEPLOY_CUSTOMER" == true ]]; then
        (cd customer && firebase target:apply hosting customer-app "$projectId" --project "$projectId")
    fi
    if [[ "$DEPLOY_ADMIN" == true ]]; then
        (cd admin && firebase target:apply hosting admin-app "$adminSiteId" --project "$projectId")
    fi

    # E. Build (Must build per client because .env is baked in)
    echo -e "${CYAN}  🛠 Building...${NC}"
    if [[ "$DEPLOY_CUSTOMER" == true ]]; then
        echo -e "    - Building Customer App..."
        (cd customer && pnpm install --quiet && pnpm build) || { echo -e "${RED}    ❌ Customer Build Failed!${NC}"; continue; }
    fi
    if [[ "$DEPLOY_ADMIN" == true ]]; then
        echo -e "    - Building Admin App..."
        (cd admin && pnpm install --quiet && pnpm build) || { echo -e "${RED}    ❌ Admin Build Failed!${NC}"; continue; }
    fi

    # F. Deployment
    echo -e "${CYAN}  🚀 Deploying to Live...${NC}"
    if [[ "$DEPLOY_ADMIN" == true ]]; then
        (cd admin && firebase deploy --only firestore:rules,firestore:indexes --project "$projectId")
    fi
    
    if [[ "$DEPLOY_CUSTOMER" == true ]]; then
        echo -e "    - Uploading Customer App..."
        (cd customer && firebase deploy --only hosting:customer-app --project "$projectId")
    fi
    
    if [[ "$DEPLOY_ADMIN" == true ]]; then
        echo -e "    - Uploading Admin App..."
        (cd admin && firebase deploy --only hosting:admin-app --project "$projectId")
    fi

    echo -e "${GREEN}  ✅ Finished: $CLIENT_NAME complete.${NC}"
done

echo -e "\n${GREEN}==============================================${NC}"
echo -e "${GREEN}   ✨ BATCH DEPLOYMENT FINISHED!             ${NC}"
echo -e "${GREEN}==============================================${NC}"

read -p "Press Enter to finish..."
