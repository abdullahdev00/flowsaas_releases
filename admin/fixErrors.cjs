const fs = require('fs');

const fixOrders = () => {
    let path = 'd:/hafizsons/admin/src/pages/Orders.tsx';
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/addNotification\(\{\s*type:\s*'error',/g, "addNotification({ title: 'Error', type: 'error',");
    content = content.replace(/addNotification\(\{\s*type:\s*'warning',/g, "addNotification({ title: 'Warning', type: 'warning',");
    fs.writeFileSync(path, content);
};

const fixSettings = () => {
    let path = 'd:/hafizsons/admin/src/pages/Settings.tsx';
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/,\s*duration:\s*\d+/g, "");
    fs.writeFileSync(path, content);
};

const fixTaxManagement = () => {
    let path = 'd:/hafizsons/admin/src/pages/TaxManagement.tsx';
    let content = fs.readFileSync(path, 'utf8');
    if (!content.includes("useNotificationStore")) {
        content = content.replace("import { Save, ShieldCheck", "import { useNotificationStore } from '../store/useNotificationStore';\nimport { Save, ShieldCheck");
        fs.writeFileSync(path, content);
    }
};

const fixTaxSync = () => {
    let path = 'd:/hafizsons/admin/src/services/taxSync.ts';
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/InvoiceType:\s*1,\s*InvoiceType:\s*1/g, "InvoiceType: 1");
    fs.writeFileSync(path, content);
};

const fixAnalyticsVault = () => {
    let path = 'd:/hafizsons/admin/src/utils/analytics_vault.ts';
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/,\s*duration:\s*\d+/g, "");
    fs.writeFileSync(path, content);
};

fixOrders();
fixSettings();
fixTaxManagement();
fixTaxSync();
fixAnalyticsVault();

console.log("Fixes applied.");
