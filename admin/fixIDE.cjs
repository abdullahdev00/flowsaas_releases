const fs = require('fs');

const fixBusinessDateModal = () => {
    let path = 'd:/hafizsons/admin/src/components/settings/BusinessDateModal.tsx';
    if (!fs.existsSync(path)) return;
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/,\s*duration:\s*\d+/g, "");
    fs.writeFileSync(path, content);
};

const fixReloadPrompt = () => {
    let path = 'd:/hafizsons/admin/src/components/ui/ReloadPrompt.tsx';
    if (!fs.existsSync(path)) return;
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/catch \(error\)/g, "catch (_error)");
    content = content.replace(/catch \(error: any\)/g, "catch (_error: any)");
    content = content.replace(/onRegisterError\(error\)/g, "onRegisterError(_error)");
    fs.writeFileSync(path, content);
};

const fixAuthContext = () => {
    let path = 'd:/hafizsons/admin/src/context/AuthContext.tsx';
    if (!fs.existsSync(path)) return;
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/catch \(error\)/g, "catch (_error)");
    content = content.replace(/catch \(error: any\)/g, "catch (_error: any)");
    fs.writeFileSync(path, content);
};

const fixConfigContext = () => {
    let path = 'd:/hafizsons/admin/src/context/ConfigContext.tsx';
    if (!fs.existsSync(path)) return;
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/catch \(error\)/g, "catch (_error)");
    content = content.replace(/catch \(error: any\)/g, "catch (_error: any)");
    fs.writeFileSync(path, content);
};

const fixThermalPrint = () => {
    let path = 'd:/hafizsons/admin/src/hooks/useThermalPrint.ts';
    if (!fs.existsSync(path)) return;
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/const isRelayEnabled = /g, "// const isRelayEnabled = ");
    fs.writeFileSync(path, content);
};

const fixKitchen = () => {
    let path = 'd:/hafizsons/admin/src/pages/Kitchen.tsx';
    if (!fs.existsSync(path)) return;
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/catch \(e\)/g, "catch (_e)");
    content = content.replace(/catch \(e: any\)/g, "catch (_e: any)");
    content = content.replace(/catch \(err\)/g, "catch (_err)");
    content = content.replace(/catch \(err: any\)/g, "catch (_err: any)");
    fs.writeFileSync(path, content);
};

const fixOrderTaker = () => {
    let path = 'd:/hafizsons/admin/src/pages/OrderTaker.tsx';
    if (!fs.existsSync(path)) return;
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/catch \(err\)/g, "catch (_err)");
    content = content.replace(/catch \(err: any\)/g, "catch (_err: any)");
    fs.writeFileSync(path, content);
};

fixBusinessDateModal();
fixReloadPrompt();
fixAuthContext();
fixConfigContext();
fixThermalPrint();
fixKitchen();
fixOrderTaker();

console.log("IDE fixes applied.");
