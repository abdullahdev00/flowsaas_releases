import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const destDir = path.join(__dirname, 'public', 'assets');
const destPath = path.join(destDir, 'sql-wasm.wasm');

// Ensure destination directory exists
if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
}

let wasmSrcPath = null;

// 1. Try direct path checks first (very fast)
const directPaths = [
    path.join(__dirname, 'node_modules/sql.js/dist/sql-wasm.wasm'),
    path.join(__dirname, 'node_modules/jeep-sqlite/node_modules/sql.js/dist/sql-wasm.wasm'),
];

for (const p of directPaths) {
    if (fs.existsSync(p)) {
        wasmSrcPath = p;
        break;
    }
}

// 2. Try scanning the .pnpm directory (fast)
if (!wasmSrcPath) {
    try {
        const pnpmDir = path.join(__dirname, 'node_modules', '.pnpm');
        if (fs.existsSync(pnpmDir)) {
            const dirs = fs.readdirSync(pnpmDir);
            for (const d of dirs) {
                if (d.startsWith('sql.js@') || d.startsWith('jeep-sqlite@')) {
                    const candidate1 = path.join(pnpmDir, d, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
                    if (fs.existsSync(candidate1)) {
                        wasmSrcPath = candidate1;
                        break;
                    }
                    const candidate2 = path.join(pnpmDir, d, 'node_modules', 'jeep-sqlite', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
                    if (fs.existsSync(candidate2)) {
                        wasmSrcPath = candidate2;
                        break;
                    }
                }
            }
        }
    } catch (e) {
        // Ignore error
    }
}

// 3. Fallback: Recursive search (thorough but slower)
if (!wasmSrcPath) {
    console.log('Direct lookups missed. Scanning node_modules (this may take a few seconds)...');
    function findFile(dir, fileName) {
        try {
            const files = fs.readdirSync(dir);
            for (const file of files) {
                const fullPath = path.join(dir, file);
                try {
                    const stat = fs.statSync(fullPath);
                    if (stat.isDirectory()) {
                        if (file === '.bin' || file === '.cache' || file === 'src' || file === 'public') continue;
                        const found = findFile(fullPath, fileName);
                        if (found) return found;
                    } else if (file === fileName) {
                        if (fullPath.includes('sql.js') && fullPath.includes('dist')) {
                            return fullPath;
                        }
                    }
                } catch (e) {
                    // Ignore error
                }
            }
        } catch (e) {
            // Ignore error
        }
        return null;
    }

    const nodeModulesDir = path.join(__dirname, 'node_modules');
    wasmSrcPath = findFile(nodeModulesDir, 'sql-wasm.wasm') || findFile(nodeModulesDir, 'sql-wasm-browser.wasm');
}

if (!wasmSrcPath) {
    console.error('Error: Could not find sql-wasm.wasm in node_modules.');
    process.exit(1);
}

console.log(`Found sql-wasm.wasm at: ${wasmSrcPath}`);
fs.copyFileSync(wasmSrcPath, destPath);
console.log(`Successfully copied sql-wasm.wasm to ${destPath}`);
