/* Screenshots of the question bank (dark and light) for a look at a change:
   node shot-bank.mjs <out folder> <subject> <unit> "<search words>" */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import puppeteer from 'puppeteer-core';
const CHROME = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const base = process.env.BASE || 'http://localhost:8782/';
const [out, subject, unit, words] = process.argv.slice(2);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ialq-shot-'));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, userDataDir: profile });
for (const theme of ['dark', 'light']) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1180, height: 1500, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((t) => { try { localStorage.setItem('ialqb_theme', t); } catch (e) { /* private mode */ } }, theme);
  await page.setRequestInterception(true);
  page.on('request', (r) => (/googlesyndication|doubleclick|googleadservices/.test(r.url()) ? r.abort() : r.continue()));
  await page.goto(base + 'questions.html?s=' + subject + '&unit=' + unit, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForSelector('.qcard', { timeout: 120000 });
  await page.evaluate(async (w) => {
    const inp = document.querySelector('.tb-search input, input[type=search]');
    inp.value = w; inp.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 1500));
    document.querySelectorAll('img.qcard-img').forEach((im) => { im.loading = 'eager'; });
    const first = document.querySelector('.qcard');
    first.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -70);
    await new Promise((r) => setTimeout(r, 2500));
    first.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -70);
  }, words);
  await new Promise((r) => setTimeout(r, 1500));
  const file = path.join(out, 'question-bank-' + subject + '-' + theme + '.png');
  await page.screenshot({ path: file });
  console.log(file);
  await page.close();
}
await browser.close();
fs.rmSync(profile, { recursive: true, force: true });
