const fs = require('fs');
const path = require('path');

// Try requiring crypto-js from admin node_modules
let CryptoJS;
try {
    CryptoJS = require(path.join(__dirname, 'admin', 'node_modules', 'crypto-js'));
} catch (e) {
    try {
        CryptoJS = require('crypto-js');
    } catch (_) {
        console.error('❌ crypto-js package not found! Please run "pnpm install" inside admin folder.');
        process.exit(1);
    }
}

const MASTER_VAULT_KEY = 'techdine_pos_custom_db_vault_key_2026';
const CLIENTS_DIR = path.join(__dirname, 'clients');
const OUTPUT_DIR = path.join(__dirname, 'generated_client_configs');

function parseEnvFile(envPath) {
    const content = fs.readFileSync(envPath, 'utf8');
    const envObj = {};
    const lines = content.split(/\r?\n/);

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const equalIdx = trimmed.indexOf('=');
        if (equalIdx > 0) {
            const key = trimmed.substring(0, equalIdx).trim();
            let value = trimmed.substring(equalIdx + 1).trim();
            // Remove quotes if present
            if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
                value = value.substring(1, value.length - 1);
            }
            envObj[key] = value;
        }
    }
    return envObj;
}

function generateConfigs() {
    console.log('\n======================================================');
    console.log('  🔐 ENCRYPTED CLIENT CONFIG GENERATOR (TechDine POS)');
    console.log('======================================================\n');

    if (!fs.existsSync(CLIENTS_DIR)) {
        console.error(`❌ Error: Clients directory not found at ${CLIENTS_DIR}`);
        return;
    }

    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    const items = fs.readdirSync(CLIENTS_DIR);
    const clientFolders = items.filter(item => {
        const fullPath = path.join(CLIENTS_DIR, item);
        return fs.statSync(fullPath).isDirectory();
    });

    if (clientFolders.length === 0) {
        console.log('⚠️ No client subdirectories found in clients/');
        return;
    }

    let successCount = 0;
    console.log(`🔍 Found ${clientFolders.length} client folders in clients/\n`);

    clientFolders.forEach(clientName => {
        const envPath = path.join(CLIENTS_DIR, clientName, '.env');
        if (!fs.existsSync(envPath)) {
            console.log(`⚠️ Skipping [${clientName}]: No .env file found.`);
            return;
        }

        try {
            const envVars = parseEnvFile(envPath);

            const firebaseConfig = {
                apiKey: envVars.VITE_FIREBASE_API_KEY || '',
                authDomain: envVars.VITE_FIREBASE_AUTH_DOMAIN || '',
                projectId: envVars.VITE_FIREBASE_PROJECT_ID || '',
                storageBucket: envVars.VITE_FIREBASE_STORAGE_BUCKET || '',
                messagingSenderId: envVars.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
                appId: envVars.VITE_FIREBASE_APP_ID || '',
                measurementId: envVars.VITE_FIREBASE_MEASUREMENT_ID || '',
                appTitle: envVars.VITE_APP_TITLE || envVars.VITE_APP_NAME || clientName
            };

            if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
                console.log(`❌ Skipping [${clientName}]: Missing VITE_FIREBASE_API_KEY or VITE_FIREBASE_PROJECT_ID in .env.`);
                return;
            }

            // AES Encrypt Payload
            const jsonStr = JSON.stringify(firebaseConfig);
            const encryptedPayload = CryptoJS.AES.encrypt(jsonStr, MASTER_VAULT_KEY).toString();

            // Save in clients/<clientName>/client_config.techdine
            const clientOutPath = path.join(CLIENTS_DIR, clientName, 'client_config.techdine');
            fs.writeFileSync(clientOutPath, encryptedPayload, 'utf8');

            // Save copy in generated_client_configs/<clientName>.techdine
            const batchOutPath = path.join(OUTPUT_DIR, `${clientName}.techdine`);
            fs.writeFileSync(batchOutPath, encryptedPayload, 'utf8');

            console.log(`✅ [${clientName}] -> Config Generated (${firebaseConfig.projectId})`);
            successCount++;
        } catch (err) {
            console.error(`❌ Failed to process [${clientName}]:`, err.message);
        }
    });

    console.log('\n------------------------------------------------------');
    console.log(`✨ Successfully generated ${successCount} / ${clientFolders.length} encrypted client config files!`);
    console.log(`📁 Files saved inside each client folder AND in:`);
    console.log(`   ${OUTPUT_DIR}`);
    console.log('======================================================\n');
}

generateConfigs();
