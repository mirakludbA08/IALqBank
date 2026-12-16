/* Builds the ready-made question bank PDFs: for every topic (Unit > Topic) of a subject, one PDF
   of all its questions and one of their mark schemes, and the same for every whole Unit. A topic's
   PDF has a contents list and is in sections by the year of the paper, newest first, each starting
   on a new page under a banner, then a last section of the AI practice questions (those predicted
   for the next exams first); a Unit's PDF has the same inside each topic, with a bigger banner
   starting each topic. They are made by the question bank's own PDF code (js/topicbank.js,
   window.IALQB_BANK) in headless Chrome, so they look like "Select for download", and the
   questions PDFs have the same lines to write on under each question that needs a written answer.

   The PDFs go to OUT/<subject>/ (default D:/claude-scratch/ialqbank/bankpdf) to be uploaded to R2
   as bank-<subject>; data/bank-pdfs-<subject>.json lists them for the question bank.

   Run from this folder after the bank data changes:
     node build-bank-pdfs.mjs                 every subject
     node build-bank-pdfs.mjs physics         one subject
     PREVIEW=1 node build-bank-pdfs.mjs ...   also copy them to bank-pdfs-preview/ (git-ignored), which
                                              the question bank reads on 127.0.0.1 / localhost
     ONLY="Formulae, Equations" KINDS=qp PREVIEW=1 node build-bank-pdfs.mjs chemistry
                                              just the topics (and Units) whose name has that text,
                                              and only their questions PDFs, to look at one before a
                                              full run; the list in data/ is left as it is
     KINDS=qp node build-bank-pdfs.mjs        only the questions PDFs (the mark scheme ones stay as
                                              they are in the list), after the question pictures change
     SIX_ONLY=1 PREVIEW=1 node build-bank-pdfs.mjs
                                              only the 6-marker PDFs: per Unit, every question part
                                              worth 6 marks on its own (isSixer in js/topicbank.js);
                                              the topic and Unit entries in the list stay as they are
     WHY_ONLY=1 KINDS=ms node build-bank-pdfs.mjs
                                              only the PDFs with a multiple-choice question that says
                                              why each wrong option is wrong (data/mcq-why-<subject>.json,
                                              or an AI question's "wrong"); the others stay in the list
     HAS="^WCH12_May2024" KINDS=ms node build-bank-pdfs.mjs chemistry
                                              only the PDFs with a question whose id matches HAS (a
                                              regular expression), after those pictures change
   then upload, for example:
     tools/upload-pdfs-r2.sh bank-physics D:/claude-scratch/ialqbank/bankpdf/physics */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { serveRoot } from './serve-root.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.OUT || 'D:/claude-scratch/ialqbank/bankpdf';
// EXTRA=1: a subject whose questions are in the extra bank (it, cs). The page is then read from
// BASE (a running tools/serve.py, which also serves the extra bank folder), the list says
// "extra": true so the bank links the PDFs in the extra bank (bankpdf/<subject>/ there: give that
// folder's parent as OUT), and a Unit with more than MAX_UNIT questions gets no whole-Unit PDF,
// because the extra bank takes no file over 25 MiB.
// UNIT_WORD=Paper: what the subject calls a Unit in the PDFs' headings (Computer Science).
const UNIT_WORD = process.env.UNIT_WORD || 'Unit';
const EXTRA = !!process.env.EXTRA;
const MAX_UNIT = Number(process.env.MAX_UNIT || (EXTRA ? 400 : Infinity));
const ONLY = process.env.ONLY || '';
const KINDS = (process.env.KINDS || 'qp,ms').split(',');
const SIX_ONLY = !!process.env.SIX_ONLY;
const WHY_ONLY = !!process.env.WHY_ONLY;
const HAS = process.env.HAS ? new RegExp(process.env.HAS) : null;
// The ids of a subject's multiple-choice questions with a reason for each wrong option.
function whyIds(subject) {
  const read = (f) => { const p = path.join(ROOT, 'data', f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}; };
  const ids = new Set(Object.keys(read('mcq-why-' + subject + '.json').items || {}));
  const ai = read('ai-' + subject + '.json');
  (Array.isArray(ai) ? ai : ai.items || []).forEach((it) => { if (it.wrong && it.wrong.length) ids.add(it.id); });
  return ids;
}
const CHROME = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome'
].find((p) => fs.existsSync(p));
const SUBJECTS = process.argv[2] ? [process.argv[2]] : ['physics', 'chemistry', 'biology', 'maths'];

// The site, served from the repo folder (pictures not checked out come from git), so the page can
// load its data and screenshots.
const site = await serveRoot(ROOT);
const base = process.env.BASE || site.base;

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Chrome keeps its profile and cache on D: (CHROME_PROFILE to change it), not in the user's temp
// folder on C:, which a big PDF run can fill.
const PROFILE = process.env.CHROME_PROFILE || 'D:/tmp/ialq-chrome-profile';
fs.mkdirSync(PROFILE, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true, protocolTimeout: 0, userDataDir: PROFILE,
  args: ['--disk-cache-dir=' + PROFILE + '/cache']
});
let page = null;
async function newPage() {
  if (page) await page.close().catch(() => {});
  page = await browser.newPage();
  // The ready-made PDFs are made without ads or other outside requests except the PDF library.
  await page.setRequestInterception(true);
  page.on('request', (r) => (/googlesyndication|doubleclick|googleadservices/.test(r.url()) ? r.abort() : r.continue()));
}
await newPage();
// A long run in one page can run it out of memory (a big Unit PDF is hundreds of megabytes of
// pictures), so a fresh page is opened every few PDFs, and a PDF that has not come back in
// PDF_TIMEOUT_MS is tried again in a new page.
const PDF_TIMEOUT_MS = Number(process.env.PDF_TIMEOUT_MS || 420000);
let currentSubject = null;
let made = 0;
async function openBank() {
  // (A local server other than this script's own may hold a request open, so with BASE the page
  // is ready when the bank has its questions, not when the network goes quiet.)
  await page.goto(base + 'questions.html?s=' + currentSubject, { waitUntil: process.env.BASE ? 'domcontentloaded' : 'networkidle0', timeout: 120000 });
  await page.waitForFunction(() => { try { return window.IALQB_BANK && window.IALQB_BANK.ids().length > 0; } catch (e) { return false; } }, { timeout: 120000 });
}
// With EXTRA a PDF over MAX_BYTES (the extra bank's 25 MiB a file, less a margin) is made again
// with its pages stored at a lower JPEG quality, until it fits.
const MAX_BYTES = EXTRA ? 25 * 1048576 : Infinity;
async function makePdf(kind, ids, heading, group) {
  let uri = await makePdfAt(kind, ids, heading, group, 0);
  for (const q of [0.5, 0.4, 0.3]) {
    if (uri.length * 0.75 <= MAX_BYTES) break;
    console.log('too big for the extra bank (' + (uri.length * 0.75 / 1048576).toFixed(1) + ' MB): again at quality ' + q);
    uri = await makePdfAt(kind, ids, heading, group, q);
  }
  return uri;
}
async function makePdfAt(kind, ids, heading, group, quality) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await newPage();
    if (attempt > 0 || made % 6 === 0) await openBank();
    made++;
    const job = page.evaluate((k, i, h, g, q) => window.IALQB_BANK.pdf(k, i, h, g, true, q || undefined), kind, ids, heading, group, quality).catch((e) => { console.log('error:', String(e).slice(0, 120)); return null; });
    let timer;
    const late = new Promise((r) => { timer = setTimeout(() => r(null), PDF_TIMEOUT_MS); });
    const uri = await Promise.race([job, late]);
    clearTimeout(timer);   // (a timer left running keeps the run open for PDF_TIMEOUT_MS after the last PDF)
    if (uri) return uri;
    console.log('error: the PDF (' + heading + ', ' + kind + ') did not come back; opening a new page and trying again');
  }
  throw new Error('could not build ' + heading);
}

for (const subject of SUBJECTS) {
  const outDir = path.join(OUT, subject);
  fs.mkdirSync(outDir, { recursive: true });
  currentSubject = subject;
  await openBank();
  made = 0;
  const all = await page.evaluate(() => window.IALQB_BANK.ids());
  const topics = new Map();
  all.forEach((it) => {
    const key = it.path[0] + ' > ' + it.path[1];
    if (!topics.has(key)) topics.set(key, { unit: it.path[0], topic: it.path[1], ids: [] });
    topics.get(key).ids.push(it.id);
  });
  const manifest = { subject, tag: 'bank-' + subject, topics: {} };
  if (EXTRA) manifest.extra = true;
  const why = WHY_ONLY ? whyIds(subject) : null;
  // With WHY_ONLY or HAS, a PDF none of whose questions they ask for keeps its entry in the list.
  const skip = (ids) => (WHY_ONLY && !ids.some((id) => why.has(id))) || (HAS && !ids.some((id) => HAS.test(id)));
  // With KINDS=qp (or ms) the other kind's PDFs are not made again: the list keeps their entries.
  const listFile = path.join(ROOT, 'data', 'bank-pdfs-' + subject + '.json');
  const old = fs.existsSync(listFile) ? JSON.parse(fs.readFileSync(listFile, 'utf8')) : {};
  // (Both keys are set here, in this order, so the list keeps its order: undefined is left out.)
  const keep = (entry, was) => ['qp', 'ms'].forEach((k) => { entry[k] = !KINDS.includes(k) && was && was[k] ? was[k] : undefined; });
  for (const [key, t] of topics) {
    if (SIX_ONLY || skip(t.ids)) { if (old.topics && old.topics[key]) manifest.topics[key] = old.topics[key]; continue; }
    if (ONLY && key.indexOf(ONLY) < 0) continue;
    const unit = (/^Unit (\S+)/.exec(t.unit) || [])[1];
    const heading = (unit ? UNIT_WORD + ' ' + unit + ', ' : '') + t.topic.replace(/^Topic \d+\s+/, '');
    const stem = slug(subject + '-' + (unit ? 'unit-' + unit : t.unit) + '-' + t.topic.replace(/^Topic \d+\s+/, ''));
    const entry = { n: t.ids.length };
    keep(entry, (old.topics || {})[key]);
    for (const kind of KINDS) {
      const started = Date.now();
      const uri = await makePdf(kind, t.ids, heading, 'year');
      const file = stem + (kind === 'qp' ? '-questions' : '-mark-scheme') + '.pdf';
      fs.writeFileSync(path.join(outDir, file), Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64'));
      const bytes = fs.statSync(path.join(outDir, file)).size;
      entry[kind] = { file, bytes };
      console.log(subject, file, t.ids.length + ' questions', (bytes / 1048576).toFixed(1) + ' MB', ((Date.now() - started) / 1000).toFixed(0) + ' s');
    }
    manifest.topics[key] = entry;
  }
  // One PDF per Unit, with a divider between its topics (and between the spec points in each).
  const units = new Map();
  all.forEach((it) => {
    if (!units.has(it.path[0])) units.set(it.path[0], []);
    units.get(it.path[0]).push(it.id);
  });
  manifest.units = {};
  for (const [unitName, ids] of units) {
    if (SIX_ONLY || skip(ids)) { if (old.units && old.units[unitName]) manifest.units[unitName] = old.units[unitName]; continue; }
    if (ONLY && unitName.indexOf(ONLY) < 0) continue;
    if (ids.length > MAX_UNIT) { console.log(subject, unitName + ': ' + ids.length + ' questions, no whole-Unit PDF'); continue; }
    const unit = (/^Unit (\S+)/.exec(unitName) || [])[1];
    const heading = unitName.replace(/^Unit\b/, UNIT_WORD);
    const stem = slug(subject + '-' + (unit ? 'unit-' + unit : unitName));
    const entry = { n: ids.length };
    keep(entry, (old.units || {})[unitName]);
    for (const kind of KINDS) {
      const started = Date.now();
      const uri = await makePdf(kind, ids, heading, 'topic-year');
      const file = stem + (kind === 'qp' ? '-questions' : '-mark-scheme') + '.pdf';
      fs.writeFileSync(path.join(outDir, file), Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64'));
      const bytes = fs.statSync(path.join(outDir, file)).size;
      entry[kind] = { file, bytes };
      console.log(subject, file, ids.length + ' questions', (bytes / 1048576).toFixed(1) + ' MB', ((Date.now() - started) / 1000).toFixed(0) + ' s');
    }
    manifest.units[unitName] = entry;
  }
  // One PDF per Unit of its 6-markers (question parts worth 6 marks on their own), by topic and year.
  const sixes = new Map();
  all.filter((it) => it.six).forEach((it) => {
    if (!sixes.has(it.path[0])) sixes.set(it.path[0], []);
    sixes.get(it.path[0]).push(it.id);
  });
  manifest.six = {};
  for (const [unitName, ids] of sixes) {
    if (skip(ids)) { if (old.six && old.six[unitName]) manifest.six[unitName] = old.six[unitName]; continue; }
    if (ONLY && unitName.indexOf(ONLY) < 0) continue;
    const unit = (/^Unit (\S+)/.exec(unitName) || [])[1];
    const heading = (unit ? UNIT_WORD + ' ' + unit : unitName) + ', 6-markers';
    const stem = slug(subject + '-' + (unit ? 'unit-' + unit : unitName) + '-6-markers');
    const entry = { n: ids.length };
    keep(entry, (old.six || {})[unitName]);
    for (const kind of KINDS) {
      const started = Date.now();
      const uri = await makePdf(kind, ids, heading, 'topic-year');
      const file = stem + (kind === 'qp' ? '-questions' : '-mark-scheme') + '.pdf';
      fs.writeFileSync(path.join(outDir, file), Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64'));
      const bytes = fs.statSync(path.join(outDir, file)).size;
      entry[kind] = { file, bytes };
      console.log(subject, file, ids.length + ' questions', (bytes / 1048576).toFixed(1) + ' MB', ((Date.now() - started) / 1000).toFixed(0) + ' s');
    }
    manifest.six[unitName] = entry;
  }
  if (process.env.PREVIEW) {
    const prev = path.join(ROOT, 'bank-pdfs-preview', 'bank-' + subject);
    fs.mkdirSync(prev, { recursive: true });
    for (const f of fs.readdirSync(outDir)) if (f.endsWith('.pdf') && (!SIX_ONLY || f.includes('-6-markers-'))) fs.copyFileSync(path.join(outDir, f), path.join(prev, f));
  }
  if (!ONLY) fs.writeFileSync(listFile, JSON.stringify(manifest, null, 1) + '\n');
  console.log(subject + ': ' + topics.size + ' topics, ' + units.size + ' units');
}
await browser.close();
site.close();
