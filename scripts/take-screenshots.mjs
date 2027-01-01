// README screenshots (assets/screenshots/*.png) from the built game, in headless Chrome.
//
//   ./play --build                          # serve frontend/dist on :4173 in another terminal
//   npm i --no-save puppeteer-core@23
//   node scripts/take-screenshots.mjs
//
// CHROME overrides the browser path. Shots are 1600x900, resized to 1280x720 here.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'http://localhost:4173/games/rustic-knights/';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const outDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'assets',
  'screenshots'
);
const SIZE = { width: 1280, height: 720 };

const SHOTS = [
  { name: 'menu', menuOnly: true, prefs: { theme: 'rustic-table', pieceSet: 'rustic' } },
  {
    name: 'rustic-table',
    prefs: { theme: 'rustic-table', pieceSet: 'rustic', clock: 'untimed' },
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2BPP3/2P2N2/PP3PPP/RNBQK2R b KQkq - 0 5',
    start: 'Play vs Self',
  },
  {
    name: 'wood-hall',
    prefs: { theme: 'wood-hall', pieceSet: 'wood-staunton', clock: '3+2' },
    fen: 'r2q1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R2QK2R w KQ - 0 9',
    start: 'Play vs Self',
  },
  {
    name: 'marble-court',
    prefs: { theme: 'marble-court', pieceSet: 'marble-club', clock: 'untimed' },
    fen: 'rnbqkb1r/ppp2ppp/4pn2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 0 4',
    start: 'Play vs Bot',
    bot: 'Normal',
  },
];

const clickText = async (page, text) => {
  const handle = await page.waitForFunction(
    (t) =>
      [...document.querySelectorAll('button')].find(
        (b) => b.textContent.trim() === t && !b.disabled
      ),
    { timeout: 15000 },
    text
  );
  await handle.asElement().click();
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1600,900'],
  defaultViewport: { width: 1600, height: 900 },
});

for (const shot of SHOTS) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log(`[${shot.name}] pageerror`, e.message));
  await page.evaluateOnNewDocument((prefs) => {
    localStorage.setItem(
      'rustic-knights-appearance',
      JSON.stringify({ customBaseSec: 300, customIncSec: 3, showFps: false, ...prefs })
    );
  }, shot.prefs);
  const url = shot.fen ? `${BASE}?fen=${encodeURIComponent(shot.fen)}` : BASE;
  await page.goto(url, { waitUntil: 'networkidle2' });
  if (!shot.menuOnly) {
    await clickText(page, shot.start);
    if (shot.bot) await clickText(page, shot.bot);
    await page.waitForSelector('canvas', { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 6000)); // let meshes spawn and the camera settle
  } else {
    await new Promise((r) => setTimeout(r, 1500));
  }
  const file = path.join(outDir, `${shot.name}.png`);
  // Downscale in the page so the PNG lands at README size without an extra image tool.
  const data = await page.screenshot({ encoding: 'base64' });
  const small = await page.evaluate(
    async (b64, size) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const canvas = Object.assign(document.createElement('canvas'), size);
      canvas.getContext('2d').drawImage(img, 0, 0, size.width, size.height);
      return canvas.toDataURL('image/png').split(',')[1];
    },
    data,
    SIZE
  );
  fs.writeFileSync(file, Buffer.from(small, 'base64'));
  console.log('wrote', file);
  await page.close();
}
await browser.close();
