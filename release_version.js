import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import readline from 'readline';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// File paths
const adminPkgPath = path.join(__dirname, 'admin', 'package.json');
const tauriConfPath = path.join(__dirname, 'admin', 'src-tauri', 'tauri.conf.json');
const cargoTomlPath = path.join(__dirname, 'admin', 'src-tauri', 'Cargo.toml');

// Read current version
let currentVersion = '6.5.0';
try {
    if (fs.existsSync(adminPkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(adminPkgPath, 'utf8'));
        currentVersion = pkg.version || '6.5.0';
    }
} catch (e) {
    console.warn('Could not read current version:', e.message);
}

console.log('====================================================');
console.log('🚀 TechDine POS - Automated Release & Version Sync');
console.log('====================================================');
console.log(`📌 Current Version: v${currentVersion}\n`);

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const targetVersionArg = process.argv[2];

async function runRelease(newVersion) {
    if (!newVersion || !/^\d+\.\d+\.\d+$/.test(newVersion.replace(/^v/i, ''))) {
        console.error('❌ Error: Invalid version format. Please use x.x.x format (e.g. 6.6.0)');
        process.exit(1);
    }

    const cleanVersion = newVersion.replace(/^v/i, '');
    const tagVersion = `v${cleanVersion}`;

    console.log(`\n⏳ Updating version to ${cleanVersion} across project files...`);

    // 1. Update admin/package.json
    if (fs.existsSync(adminPkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(adminPkgPath, 'utf8'));
        pkg.version = cleanVersion;
        fs.writeFileSync(adminPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
        console.log(`  ✅ Updated admin/package.json -> ${cleanVersion}`);
    }

    // 2. Update admin/src-tauri/tauri.conf.json
    if (fs.existsSync(tauriConfPath)) {
        const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'));
        tauriConf.version = cleanVersion;
        fs.writeFileSync(tauriConfPath, JSON.stringify(tauriConf, null, 2) + '\n', 'utf8');
        console.log(`  ✅ Updated admin/src-tauri/tauri.conf.json -> ${cleanVersion}`);
    }

    // 3. Update admin/src-tauri/Cargo.toml
    if (fs.existsSync(cargoTomlPath)) {
        let cargoContent = fs.readFileSync(cargoTomlPath, 'utf8');
        cargoContent = cargoContent.replace(/^version\s*=\s*"[^"]+"/m, `version = "${cleanVersion}"`);
        fs.writeFileSync(cargoTomlPath, cargoContent, 'utf8');
        console.log(`  ✅ Updated admin/src-tauri/Cargo.toml -> ${cleanVersion}`);
    }

    console.log(`\n🔄 Executing Git commands...`);

    try {
        console.log(`  ➔ git add .`);
        execSync('git add .', { stdio: 'inherit', cwd: __dirname });

        const commitMessage = `${tagVersion} released`;
        console.log(`  ➔ git commit -m "${commitMessage}"`);
        execSync(`git commit -m "${commitMessage}"`, { stdio: 'inherit', cwd: __dirname });

        console.log(`  ➔ git push origin main`);
        execSync('git push origin main', { stdio: 'inherit', cwd: __dirname });

        console.log(`  ➔ git tag -f ${tagVersion} -m "${commitMessage}"`);
        execSync(`git tag -f ${tagVersion} -m "${commitMessage}"`, { stdio: 'inherit', cwd: __dirname });

        console.log(`  ➔ git push origin ${tagVersion} --force`);
        execSync(`git push origin ${tagVersion} --force`, { stdio: 'inherit', cwd: __dirname });

        console.log(`\n🎉 SUCCESS! Release ${tagVersion} completed and pushed to GitHub!`);
    } catch (err) {
        console.error('\n❌ Git operation failed:', err.message);
        process.exit(1);
    }
}

if (targetVersionArg) {
    rl.close();
    runRelease(targetVersionArg);
} else {
    rl.question(`Enter new version (e.g. 6.6.0): `, (answer) => {
        rl.close();
        runRelease(answer.trim());
    });
}
