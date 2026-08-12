import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const pkgPath = path.join(__dirname, 'admin', 'package.json');
let version = '6.8.0';

try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    version = pkg.version || '6.8.0';
} catch (e) {}

const nsisDir = path.join(__dirname, 'admin', 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const msiDir = path.join(__dirname, 'admin', 'src-tauri', 'target', 'release', 'bundle', 'msi');

let installerFileName = `TechDine.Admin_${version}_x64-setup.exe`;
let sigContent = '';

// Check nsis dir for .sig or setup file
if (fs.existsSync(nsisDir)) {
    const files = fs.readdirSync(nsisDir);
    const exeFile = files.find(f => f.endsWith('.exe'));
    const sigFile = files.find(f => f.endsWith('.sig'));
    if (exeFile) installerFileName = exeFile;
    if (sigFile) {
        sigContent = fs.readFileSync(path.join(nsisDir, sigFile), 'utf8').trim();
    }
} else if (fs.existsSync(msiDir)) {
    const files = fs.readdirSync(msiDir);
    const msiFile = files.find(f => f.endsWith('.msi'));
    const sigFile = files.find(f => f.endsWith('.sig'));
    if (msiFile) installerFileName = msiFile;
    if (sigFile) {
        sigContent = fs.readFileSync(path.join(msiDir, sigFile), 'utf8').trim();
    }
}

const latestJsonData = {
    version: version,
    notes: `TechDine Admin v${version} Release`,
    pub_date: new Date().toISOString(),
    platforms: {
        "windows-x86_64": {
            signature: sigContent,
            url: `https://github.com/abdullahdev00/hafizsons/releases/download/v${version}/${installerFileName}`
        }
    }
};

const outputPath = path.join(__dirname, 'latest.json');
fs.writeFileSync(outputPath, JSON.stringify(latestJsonData, null, 2) + '\n', 'utf8');

console.log('====================================================');
console.log('✅ Generated latest.json for GitHub Release:');
console.log('====================================================');
console.log(JSON.stringify(latestJsonData, null, 2));
console.log(`\n📁 File saved to: ${outputPath}`);
