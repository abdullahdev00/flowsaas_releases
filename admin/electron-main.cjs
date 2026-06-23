const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const express = require('express');
const cors = require('cors');
const escpos = require('escpos');
const USB = require('escpos-usb');
const Network = require('escpos-network');
const dotenv = require('dotenv');
const fs = require('fs');
const os = require('os');

// Load environment variables if .env exists
dotenv.config();

const API_PORT = process.env.PORT || 3001;
const CLIENT_ID = process.env.CLIENT_ID || 'hafizsons';

if (ipcMain) {
    ipcMain.on('is-main-host', (event) => {
        // If running in local server mode, this is a host
        event.returnValue = !!API_PORT;
    });

    ipcMain.handle('get-local-ip', async () => {
        const interfaces = os.networkInterfaces();
        const candidates = [];
        let systemChoice = null;

        // 🏆 Strategy 1: The "Physical Header" Discovery (Windows ONLY)
        // Find the physical adapter that is currently UP and has the lowest metric.
        // This explicitly ignores VirtualBox, VMware, and other software-defined adapters.
        if (process.platform === 'win32') {
            try {
                const { execSync } = require('child_process');
                // 🚀 POWER-UP: Find the interface with the actual Default Gateway (Active Internet/Lan)
                // This is the single most reliable way to find the "Correct" IP on multi-homed Windows machines.
                const psCmd = `powershell -Command "$route = Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Sort-Object RouteMetric | Select-Object -First 1; if ($route) { $adapter = Get-NetAdapter -InterfaceIndex $route.InterfaceIndex; $ipInfo = Get-NetIPAddress -InterfaceIndex $route.InterfaceIndex -AddressFamily IPv4 | Select-Object -First 1; if ($ipInfo) { @{ IPAddress = $ipInfo.IPAddress; InterfaceAlias = $adapter.Name } | ConvertTo-Json } else { '' } } else { '' }"`;
                const output = execSync(psCmd).toString().trim();
                
                if (output && output.startsWith('{')) {
                    const parsed = JSON.parse(output);
                    const ip = parsed.IPAddress;
                    const name = parsed.InterfaceAlias;
                    
                    if (ip && ip !== '127.0.0.1') {
                        systemChoice = { address: ip, name: name || 'Physical Adapter' };
                        console.log(`🎯 Windows Primary Route Detected: ${ip} (${name})`);
                    }
                }
            } catch (e) {
                console.error('PowerShell Route Discovery failed, falling back to heuristic:', e.message);
            }
        }

        console.log('--- Network Interface Heuristic Audit ---');
        for (const name of Object.keys(interfaces)) {
            // Updated filtering to catch common virtual/cloud/container names
            // Specifically targeting VirtualBox, VMware, and WSL common names
            const isVirtual = /virtual|vbox|vmware|pseudo|docker|veth|lo|fallback|ifb|host-only|tap|wsl|vEthernet|hyper-v|loopback|bridge/i.test(name);
            const isWiFi = /wi-fi|wlan|wireless/i.test(name);
            const isEthernet = /ethernet/i.test(name) && !isVirtual;
            
            // Common physical driver names in the description/name
            const isPhysicalBrand = /intel|realtek|qualcomm|broadcom|killer|marvell/i.test(name);

            for (const iface of interfaces[name]) {
                if (iface.family === 'IPv4' && !iface.internal) {
                    // ⚠️ ABSOLUTE SKIP FOR VIRTUALBOX/VMWARE COMMON SUBNETS
                    if (iface.address.startsWith('192.168.56.') || iface.address.startsWith('192.168.99.')) {
                        console.log(`[NETWORK] Skipping explicitly blacklisted IP: ${iface.address}`);
                        continue;
                    }

                    let score = 0;
                    
                    if (isWiFi) score += 200;
                    if (isEthernet) score += 150;
                    if (isPhysicalBrand) score += 100;
                    
                    if (isVirtual) score -= 5000;

                    // Address Range Penalties (Aggressive for common VM ranges)
                    if (iface.address.startsWith('169.254.')) score -= 20000;   // APIPA (No connection)
                    if (iface.address.startsWith('172.17.')) score -= 5000;     // Docker Default
                    
                    // Penalize Host-Only common ranges (often 10., 172.16-31.)
                    if (iface.address.startsWith('172.')) {
                        const octets = iface.address.split('.');
                        const secondOctet = parseInt(octets[1]);
                        if (secondOctet >= 16 && secondOctet <= 31) score -= 8000;
                    }

                    // Penalize default gateway-like host addresses (.1, .254) as they are often virtual host IPs
                    // UNLESS this was the one picked by PowerShell
                    if ((iface.address.endsWith('.1') || iface.address.endsWith('.254')) && (!systemChoice || iface.address !== systemChoice.address)) {
                        score -= 2000;
                    }

                    // Standard Private Range Bonus (Prefer common home/office subnets)
                    if (iface.address.startsWith('192.168.')) score += 100;
                    if (iface.address.startsWith('10.')) score += 50;

                    // MASSIVE Bonus if this matches what systemChoice found (Gateway confirmed)
                    if (systemChoice && iface.address === systemChoice.address) {
                        score += 50000;
                    }

                    console.log(`[${name}] ${iface.address} - Heuristic Score: ${score}`);
                    candidates.push({ 
                        address: iface.address, 
                        score, 
                        name,
                        isPrimary: systemChoice && iface.address === systemChoice.address 
                    });
                }
            }
        }

        // Sort candidates and return all
        if (candidates.length > 0) {
            candidates.sort((a, b) => b.score - a.score);
            console.log(`🚀 Found ${candidates.length} network interfaces. Best: ${candidates[0].address}`);
            return candidates.map(c => ({
                address: c.address,
                name: c.name,
                score: c.score,
                isPrimary: c.isPrimary
            }));
        }

        // Fallback for isolated machines
        return [{ address: 'localhost', name: 'loopback', score: -1000 }];
    });
}

// 💼 Helper to get dynamic AppData path
const getConfigPath = () => path.join(app.getPath('userData'), 'client-config.json');

// ⚡ Auto-activate or update machine configuration if .env contains client credentials
const hasEnvConfig = process.env.VITE_FIREBASE_PROJECT_ID && 
                     process.env.VITE_FIREBASE_PROJECT_ID !== 'YOUR_PROJECT_ID' &&
                     process.env.VITE_FIREBASE_PROJECT_ID !== '';
if (hasEnvConfig) {
    try {
        const configPath = getConfigPath();
        const envConfig = {
            firebaseConfig: {
                apiKey: process.env.VITE_FIREBASE_API_KEY,
                authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
                projectId: process.env.VITE_FIREBASE_PROJECT_ID,
                storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || "",
                messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
                appId: process.env.VITE_FIREBASE_APP_ID,
                measurementId: process.env.VITE_FIREBASE_MEASUREMENT_ID || ""
            },
            appTitle: process.env.VITE_APP_TITLE || 'Flow Saas',
            appName: process.env.VITE_APP_NAME || 'Flow Saas',
            appDescription: process.env.VITE_APP_DESCRIPTION || '',
            themeColor: process.env.VITE_APP_THEME_COLOR || '#B8860B'
        };

        let shouldWrite = true;
        if (fs.existsSync(configPath)) {
            const existingData = fs.readFileSync(configPath, 'utf8');
            try {
                const existingConfig = JSON.parse(existingData);
                if (existingConfig?.firebaseConfig?.projectId === envConfig.firebaseConfig.projectId &&
                    existingConfig?.firebaseConfig?.apiKey === envConfig.firebaseConfig.apiKey) {
                    shouldWrite = false;
                }
            } catch (e) {}
        }

        if (shouldWrite) {
            fs.writeFileSync(configPath, JSON.stringify(envConfig, null, 2), 'utf8');
            console.log('⚡ [Auto-Activation] Machine automatically activated/synced using .env credentials!');
        }
    } catch (e) {
        console.error('❌ Failed to auto-write config from .env:', e);
    }
}

// --- IPC HANDLERS FOR DYNAMIC CLIENT CREDENTIALS --- //
ipcMain.on('get-client-config', (event) => {
    try {
        const configPath = getConfigPath();
        if (fs.existsSync(configPath)) {
            const data = fs.readFileSync(configPath, 'utf8');
            event.returnValue = JSON.parse(data);
        } else {
            event.returnValue = null;
        }
    } catch (e) {
        console.error('Failed to read config file', e);
        event.returnValue = null;
    }
});

ipcMain.handle('set-client-config', async (event, config) => {
    try {
        const configPath = getConfigPath();
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error('Failed to write config file', e);
        return false;
    }
});

ipcMain.handle('clear-client-config', async (event) => {
    try {
        const configPath = getConfigPath();
        if (fs.existsSync(configPath)) fs.unlinkSync(configPath);
        return true;
    } catch (e) {
        console.error('Failed to clear config file', e);
        return false;
    }
});
// --------------------------------------------------- //

const expressApp = express();
let KITCHEN_PRINTER_IP = process.env.KITCHEN_IP || '192.168.1.100';

/**
 * 🛠️ Local Printer Server (Internal Relay)
 * This allows the UI to speak to hardware via local API calls.
 */
expressApp.use(cors());
expressApp.use(express.json({ limit: '50mb' }));
expressApp.use(express.urlencoded({ limit: '50mb', extended: true }));

// Mount the Offline NoSQL Datastore REST API Interface
const localApi = require('./local-server/api.cjs');
expressApp.use('/api', localApi);

expressApp.get('/status', (req, res) => {
    res.json({
        status: 'online',
        client: CLIENT_ID,
        mode: 'desktop-integrated',
        kitchenIp: KITCHEN_PRINTER_IP
    });
});

expressApp.get('/printers/usb', (req, res) => {
    try {
        const usb = require('usb');
        const list = usb.getDeviceList().filter(device => {
            try {
                if (device.configDescriptor) {
                    return device.configDescriptor.interfaces.some(
                        (iface) => iface.some((altSetting) => altSetting.bInterfaceClass === 7) // 7 is Printer Class
                    );
                }
            } catch (e) { }
            return false;
        }).map(d => ({
            vid: d.deviceDescriptor.idVendor,
            pid: d.deviceDescriptor.idProduct,
            name: `USB Printer (VID: ${d.deviceDescriptor.idVendor}, PID: ${d.deviceDescriptor.idProduct})`
        }));

        // Always append a fallback default option
        list.push({ vid: 'default', pid: 'default', name: 'Default USB Printer (Auto)' });
        res.json({ success: true, printers: list });
    } catch (e) {
        res.json({ success: true, printers: [{ vid: 'default', pid: 'default', name: 'Default USB Printer (Auto)' }] });
    }
});

expressApp.post('/print/dynamic', async (req, res) => {
    const { targets, job } = req.body;
    const incomingClientId = req.headers['x-client-id'];

    if (incomingClientId !== CLIENT_ID) {
        return res.status(403).json({ success: false, error: 'Unauthorized Client ID' });
    }

    try {
        for (const config of targets || []) {
            await printToTarget(config, job);
        }
        res.json({ success: true });
    } catch (err) {
        console.error('Print Error:', err);
        res.status(500).json({ success: false, error: String(err) });
    }
});

expressApp.post('/print', async (req, res) => {
    // Keep backward compatibility for old printing logic
    const job = req.body;
    const incomingClientId = req.headers['x-client-id'];
    if (incomingClientId !== CLIENT_ID) return res.status(403).json({ success: false, error: 'Unauthorized Client ID' });

    try {
        if (job.type === 'customer' || job.type === 'all') await printToTarget({ type: 'usb' }, job);
        if (job.type === 'kot' || job.type === 'all') await printToTarget({ type: 'network', ip: KITCHEN_PRINTER_IP, role: 'kot' }, job);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false, error: String(err) });
    }
});

async function printToTarget(config, job) {
    return new Promise((resolve, reject) => {
        try {
            let device;
            if (config.type === 'network') {
                device = new Network(config.ip || '192.168.1.100');
            } else {
                if (config.vid && config.vid !== 'default' && config.pid !== 'default') {
                    device = new USB(parseInt(config.vid), parseInt(config.pid));
                } else {
                    device = new USB();
                }
            }

            const printer = new escpos.Printer(device);
            device.open((err) => {
                if (err) return reject(err);

                const isKot = config.role === 'kot';

                printer.font('a').align('ct');

                if (isKot) {
                    printer.size(2, 2).text(config.name || "K.O.T").text("---------------")
                        .size(1, 1).feed(1).align('lt')
                        .text(`Table: ${job.table || 'Self'}`)
                        .text(`Items:`)
                        .text(job.itemsSummary || "");
                } else {
                    printer.style('bu').size(1, 1)
                        .text(job.restaurantName || "RESTAURANT")
                        .text(config.name || "Counter Bill")
                        .feed(1)
                        .align('lt')
                        .text(`Order ID: ${job.orderId}`)
                        .text(`Date: ${new Date().toLocaleString()}`)
                        .text("--------------------------------")
                        .text(job.itemsText || "")
                        .text("--------------------------------")
                        .text(`Total: ${job.total}`);
                }

                printer.feed(3).cut().close(() => resolve());
            });
        } catch (e) { reject(e); }
    });
}

// Start Internal API (Bound to 0.0.0.0 to allow waiter connections)
expressApp.listen(API_PORT, '0.0.0.0', () => {
    console.log(`✅ Local Server + Printing API running at http://0.0.0.0:${API_PORT}`);
});

/**
 * 🖥️ Electron Window Management
 */
function createWindow() {
    const win = new BrowserWindow({
        width: 1280,
        height: 800,
        title: 'Tech Dine - Powered by FlowSaas',
        icon: path.join(__dirname, 'public/logo.png'), // Using PNG for compatibility
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.cjs')
        }
    });

    // Check for --dev flag or NODE_ENV
    const isDev = process.argv.includes('--dev') || process.env.NODE_ENV === 'development';

    // In development, load from Vite
    // In production, load from build folder
    if (isDev) {
        win.loadURL('http://localhost:5173');
    } else {
        win.loadFile(path.join(__dirname, 'dist/index.html'));
    }

    console.log(`🌐 Loading App (isDev: ${isDev})`);

    // Open DevTools to see errors
    win.webContents.openDevTools();

    // Remove Menu Bar
    win.removeMenu();
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
