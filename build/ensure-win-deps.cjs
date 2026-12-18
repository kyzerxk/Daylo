// Installe les binaires Windows de la reconnaissance vocale avant d'empaqueter (utile depuis Linux/macOS).
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ver = require('../node_modules/sherpa-onnx-node/package.json').version;
const dir = path.join(__dirname, '..', 'node_modules', 'sherpa-onnx-win-x64');
let ok = false;
try { ok = require(path.join(dir, 'package.json')).version === ver; } catch {}
if (!ok) execSync(`npm install --no-save --force sherpa-onnx-win-x64@${ver}`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
if (!fs.existsSync(path.join(dir, 'sherpa-onnx.node'))) throw new Error('sherpa-onnx-win-x64 manquant');
