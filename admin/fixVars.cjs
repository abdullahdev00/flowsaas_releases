const fs = require('fs');

const fixLocalServerWatcher = () => {
    let path = 'd:/hafizsons/admin/src/components/layout/LocalServerWatcher.tsx';
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/catch \(e\)/g, "catch (_e)");
    content = content.replace(/catch \(err\)/g, "catch (_err)");
    content = content.replace(/catch \(err: any\)/g, "catch (_err: any)");
    fs.writeFileSync(path, content);
};

const fixOrderTaker = () => {
    let path = 'd:/hafizsons/admin/src/pages/OrderTaker.tsx';
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/catch \(err: any\)/g, "catch (_err: any)");
    content = content.replace(/catch \(err\)/g, "catch (_err)");
    content = content.replace(/const startTime = performance\.now\(\);/g, "// const startTime = performance.now();");
    fs.writeFileSync(path, content);
};

const fixUseStaffStore = () => {
    let path = 'd:/hafizsons/admin/src/store/useStaffStore.ts';
    let content = fs.readFileSync(path, 'utf8');
    content = content.replace(/catch \(err: any\)/g, "catch (_err: any)");
    content = content.replace(/catch \(err\)/g, "catch (_err)");
    fs.writeFileSync(path, content);
};

fixLocalServerWatcher();
fixOrderTaker();
fixUseStaffStore();

console.log("Fixes applied for variables.");
