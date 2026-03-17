const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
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
        for (const name of Object.keys(interfaces)) {
            for (const iface of interfaces[name]) {
                // Check for IPv4 and skip internal (localhost)
                if (iface.family === 'IPv4' && !iface.internal) {
                    return iface.address;
                }
            }
        }
        return '127.0.0.1';
    });
}

// 💼 Helper to get dynamic AppData path
const getConfigPath = () => path.join(app.getPath('userData'), 'client-config.json');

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
expressApp.use(bodyParser.json());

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
        title: 'Hafizsons POS Admin',
        icon: path.join(__dirname, 'public/logo.png'), // Fallback if exists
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
