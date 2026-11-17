/* Maths notes — configuration for the shared notes script (js/script.js).
   Load this after js/sitemap.js and before script.js on every maths notes page. The page
   list lives in js/sitemap.js, grouped by the units of the Pearson Edexcel IAL Maths
   specification (the 14 Pure, Further Pure, Mechanics, Statistics and Decision units); it also builds the top navigation's
   Maths menu. Here it builds the sidebar and the prev/next links. */
window.NOTES_SUBJECT = 'maths';
window.NOTES_LOGO = 'Maths Notes';
window.NOTES_DIR = 'notes/maths/';
document.documentElement.setAttribute('data-subject', 'maths');
// Marks a notes page, so css/styles.css (loaded on every page of the site) styles only these pages.
document.documentElement.classList.add('is-notes');

window.NOTES_SITE = (window.IALQB_SITE && window.IALQB_SITE.maths.notes) || [];
