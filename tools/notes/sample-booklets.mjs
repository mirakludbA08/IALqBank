/* Makes a sample questions PDF of one whole paper per subject, with the question bank's own PDF
   maker (js/topicbank.js), to look at a layout before the ready-made PDFs are rebuilt.

     node sample-booklets.mjs <out folder> physics:WPH14_Jun2025 cs:CS9618_12_Jun2023 ...
   BASE is the local site (python tools/serve.py 8782 by default). */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find((p) => fs.existsSync(p));
const base = process.env.BASE || 'http://localhost:8782/';
const out = process.argv[2];
const jobs = process.argv.slice(3).map((a) => a.split(':'));
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ialq-sample-'));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, protocolTimeout: 0, userDataDir: profile });
for (const [subject, paper] of jobs) {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request', (r) => (/googlesyndication|doubleclick|googleadservices/.test(r.url()) ? r.abort() : r.continue()));
  await page.goto(base + 'questions.html?s=' + subject, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => { try { return window.IALQB_BANK && window.IALQB_BANK.ids().length > 0; } catch (e) { return false; } }, { timeout: 120000 });
  const ids = await page.evaluate((p) => window.IALQB_BANK.ids().map((x) => x.id).filter((id) => id.startsWith(p + '-'))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), paper);
  for (const kind of (process.env.KINDS || 'qp').split(',')) {
    const uri = await page.evaluate((k, i, h) => window.IALQB_BANK.pdf(k, i, h, null, true), kind, ids, paper.replace(/_/g, ' ') + ' (sample)');
    const file = path.join(out, subject + '-' + paper + '-' + (kind === 'qp' ? 'questions' : 'mark-scheme') + '.pdf');
    fs.writeFileSync(file, Buffer.from(String(uri).split(',')[1], 'base64'));
    console.log(file, ids.length + ' questions', Math.round(fs.statSync(file).size / 1024) + ' KB');
  }
  await page.close();
}
await browser.close();
fs.rmSync(profile, { recursive: true, force: true });
