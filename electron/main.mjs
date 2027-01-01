import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { BASE_PATH, createStaticApp } from '../scripts/static-app.mjs';

function distDirectory() {
  return path.join(app.getAppPath(), 'frontend', 'dist');
}

app.whenReady().then(() => {
  const distDir = distDirectory();
  const indexHtml = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexHtml)) {
    console.error(`Missing production build: ${indexHtml}`);
    app.quit();
    return;
  }

  const server = createStaticApp(distDir);
  server.listen(0, '127.0.0.1', () => {
    const address = server.address();
    const port = address && typeof address === 'object' ? address.port : 0;
    const window = new BrowserWindow({
      width: 1280,
      height: 800,
      title: 'Rustic Knights',
      autoHideMenuBar: true,
      backgroundColor: '#14141c',
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    window.loadURL(`http://127.0.0.1:${port}${BASE_PATH}/`);
    window.on('closed', () => {
      server.close();
    });
  });
});

app.on('window-all-closed', () => {
  app.quit();
});
