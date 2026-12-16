/* Edexcel IT notes: configuration for the shared notes script (js/script.js).
   Load this after js/sitemap.js and before script.js on every Edexcel IT notes page. The page list
   lives in js/sitemap.js (written there by tools/notes/build-cs-it-notes.py), grouped by the Pearson
   Edexcel International A Level Information Technology specification (topics 1 to 19, Units 1 to 4);
   it also builds the top navigation's menu. Here it builds the sidebar and the prev/next links.
   Cambridge IT (9626) is the subject "it"; this one is "it-edexcel". */
window.NOTES_SUBJECT = 'it-edexcel';
window.NOTES_LOGO = 'Edexcel IT Notes';
window.NOTES_DIR = 'notes/it-edexcel/';
document.documentElement.setAttribute('data-subject', 'it-edexcel');
// Marks a notes page, so css/styles.css (loaded on every page of the site) styles only these pages.
document.documentElement.classList.add('is-notes');
// The ready-made PDFs of these notes are kept with the extra bank, not in the site's own pdf/ folder.
window.NOTES_PDF_BASE = (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '/_xbank' : 'https://ialprep-bank.pages.dev') + '/pdf/';

window.NOTES_SITE = (window.IALQB_SITE && window.IALQB_SITE['it-edexcel'].notes) || [];
