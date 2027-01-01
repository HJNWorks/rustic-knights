#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_PATH, createStaticApp } from './static-app.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(repoRoot, 'frontend', 'dist');
const port = Number(process.env.PORT || 4173);

function build() {
  return new Promise((resolve, reject) => {
    const child = spawn('npm', ['run', 'build'], {
      cwd: repoRoot,
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`npm run build exited with ${code}`));
    });
  });
}

function lanUrls() {
  const urls = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) {
        urls.push(`http://${entry.address}:${port}${BASE_PATH}/`);
      }
    }
  }
  return urls;
}

const indexHtml = path.join(distDir, 'index.html');
if (process.argv.includes('--build') || !fs.existsSync(indexHtml)) {
  await build();
}

const server = createStaticApp(distDir);
server.listen(port, '0.0.0.0', () => {
  console.log('Rustic Knights');
  console.log(`  Local:   http://localhost:${port}${BASE_PATH}/`);
  for (const url of lanUrls()) {
    console.log(`  Network: ${url}`);
  }
});
