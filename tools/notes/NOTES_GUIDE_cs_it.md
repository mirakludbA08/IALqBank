# Writing the Computer Science and IT notes

The notes for Computer Science (`cs`, Cambridge International AS & A Level 9618) and IT (`it`,
Cambridge International AS & A Level Information Technology 9626) are written as small HTML fragments, one
per spec point, and `tools/notes/build-cs-it-notes.py` joins them into the pages under
`notes/cs/` and `notes/it/`. This file is the brief for whoever writes a fragment.

A page is one syllabus section (CS) or one topic (IT). Its source folder is
`tools/notes/src/<subject>/<NN>/` (`NN` = the section or topic number, two digits), holding:

- `intro.html`: a front-matter comment and one paragraph (below);
- one file per spec point, named by its number: `1.1.html`, `1.2.html`, ...

## What the reader needs

A student aged 16 to 19 revising for the exam, often on a phone, often with English as a second
language. They want to know exactly what the syllabus asks, understand it, see how it is examined,
and check themselves. So:

- **Cover everything.** Every learning statement of the spec point, and every item in its
  guidance (each named term, device, protocol, algorithm, keyword, instruction), must be taught
  in the fragment: defined, explained, and where it is a method, shown worked. Nothing in the
  syllabus text for your spec point may be left out. Do not add content that is not on the syllabus
  unless it is needed to understand something that is; mark any such aside clearly as extra.
- **Do not overwhelm.** Short sentences, plain British English, one idea per sentence. Define a
  term the first time it appears, in bold. Prefer a table for comparisons, a numbered list for a
  sequence, a diagram for a structure. No filler, no motivational talk, no history unless examined.
  No em dashes; no emoji. Do not address the syllabus by copying it: explain it.
- **Be right.** Facts must be correct and match the mark schemes. The digest file for the spec
  point (below) shows how past questions were asked and what the mark scheme credited: use its
  wording for definitions and marking points, and never contradict it. If the digest shows a
  typical question type (a calculation, a trace table, a "describe the steps" answer), include a
  worked example of that type.

## Inputs to read

- CS: `C:\ABKclaudeThingies\IALprep\bank\spec\cs-syllabus.txt` (the syllabus statements and
  guidance; find your section) and `...\bank\spec\cs-taxonomy.txt` (the codes).
- IT: `C:\ABKclaudeThingies\IALprep\bank\spec\it-syllabus.txt` (the syllabus content, every
  sub-topic with its bullet points; find your topic) and `...\bank\spec\it-taxonomy.txt` (the codes).
  Each first-level bullet of a sub-topic is a learning statement; its indented bullets are the
  items that must each be taught.
- Past questions for a spec point: `C:\ABKclaudeThingies\IALprep\bank\<subject>\_notes_in\<n.m>.txt`.

## intro.html

```html
<!--
title: Information representation
description: One sentence, at most 155 characters, saying what the page covers (for search engines).
blurb: At most 10 words for the menu: binary, hexadecimal, images, sound, compression
-->
<p class="IntroductionText">Two to four sentences: what this section is about, how its parts fit
together, and which paper examines it.</p>
```

## A spec point file (`1.1.html`)

Start with the heading, exactly in this form (the id is `sp-` + the number with a hyphen):

```html
<h2 class="section-title" id="sp-1-1"><span class="spec-badge"><small>Spec</small>1.1</span>Data representation</h2>
```

Then, in this order (leave out a block only when it truly does not apply):

1. `<div class="callout spec"><p>...</p></div>`: "What you need to know", the spec point's
   statements in your own words, as one short paragraph or a `<ul>`.
2. `<ul class="key-concepts"><li>...</li></ul>`: the 3 to 7 facts to remember.
3. The teaching, split with `<h3 class="sub-title">` headings (one per learning statement or
   natural group). Use `<p class="explanation">`, `<ul>`, `<ol>`, and:
   - a table: `<div class="table-wrap"><table><thead><tr><th>..</th></tr></thead><tbody>..</tbody></table></div>`
   - a worked example, revealed step by step:
     `<div class="derive" data-title="Denary 77 to binary"><div class="step"><p>The question.</p></div><div class="step"><p>First step.</p></div><div class="step"><p>Answer.</p><p class="why">Why this works or how to check it.</p></div></div>`
   - a code listing that is only read: `<pre class="code" data-lang="pseudocode"><code>...</code></pre>`
     (`data-lang`: `pseudocode`, `python`, `sql`, `html`, `css`, `js`, `asm`, `text`)
   - a diagram: `<figure class="diagram"> <svg ...>...</svg> <figcaption>What it shows.</figcaption></figure>` (rules below)
4. Callouts where they help (not after every paragraph):
   - `<div class="callout ms"><p>...</p></div>`: what mark schemes credit, from the digest
     ("For 'describe how a laser printer works' the marks are for: ...").
   - `<div class="callout tip"><p>...</p></div>`: an exam technique or a way to remember.
   - `<div class="callout warn"><p>...</p></div>`: a common mistake the digest or experience shows.
   - `<div class="callout example"><p>...</p></div>`: a short real-world example.
5. At most two interactive blocks per spec point, and only where doing beats reading (see below).
6. End with `<h3 class="sub-title">Quick check</h3>` and 3 to 5 multiple-choice questions:

```html
<div class="mcq"><p class="mcq-q">Which register holds the address of the next instruction?</p><div class="mcq-options"><button data-correct>Program counter</button><button data-why="The MAR holds the address currently being read from or written to.">Memory address register</button><button data-why="The CIR holds the instruction being decoded.">Current instruction register</button><button data-why="The accumulator holds the result of the ALU.">Accumulator</button></div><p class="mcq-why">The PC is copied to the MAR at the start of each cycle and then incremented.</p></div>
```
   One button has `data-correct`; every other has `data-why` saying why it is wrong. Vary the
   position of the correct answer. Test understanding, not trivia.

Finish the file with a coverage comment, one line per syllabus statement or guidance item, so the
page can be checked: `<!-- coverage: "show understanding of binary prefixes" -> Binary prefixes (h3) -->`.

### Text rules

- Everything is HTML. Escape `<`, `>` and `&` in text and inside `<pre>`/`<code>` as `&lt;`,
  `&gt;`, `&amp;`. No Markdown, no LaTeX, no `<script>`, no `<style>`, no `style=` attributes, no
  `<h1>`, no `<h2>` other than the heading, no images other than inline SVG.
- Subscripts and powers with `<sub>` and `<sup>` (2<sup>8</sup>). Inline code, identifiers and
  values in `<code>`.
- CS pseudocode follows the Cambridge pseudocode guide: keywords in capitals, `←` for assignment,
  `//` comments, `DECLARE Name : TYPE`, arrays `ARRAY[1:10] OF INTEGER`, 3 or 4 spaces of indent.
- IT pages: this is Cambridge 9626. Topics 1 to 7 and 12 to 16 are theory (Papers 1 and 3): the
  exam asks to describe, explain, compare, discuss and evaluate, so give the points a mark scheme
  credits, with advantages and disadvantages where the syllabus asks for them. Topics 8 to 11 and
  17 to 21 are also examined by practical tasks done on a computer (Papers 2 and 4): teach the
  method as numbered steps, name no brand of software, and show what is typed. Spreadsheet
  formulas in the usual syntax (`=VLOOKUP(B2,Rates!$A$2:$C$9,3,FALSE)`) as a
  `<pre class="code" data-lang="text">` listing with a small table of the cells they act on;
  database queries as a table of fields and criteria, the way a query design grid shows them;
  mail merge fields and rules written out (`{ IF { MERGEFIELD Balance } > 0 "..." "..." }`).
  Topic 21 (programming for the web) is HTML, CSS and JavaScript: use `web` and `js` runners.
  Topic 4 (algorithms and flowcharts) uses pseudocode and flowchart diagrams: draw flowcharts as
  SVG diagrams with the standard symbols, and use the `pseudocode` runner only for code that
  stays inside what the runner supports.
- British spelling. "Mark scheme", not "markscheme". Say "the exam" or "Paper 1", not "CAIE says".
- IT front matter: the `description` starts "Revise Cambridge IT (9626) Topic N:".

### Diagrams (inline SVG)

Draw one where a structure, flow or layout is being described (a topology, the Von Neumann model,
the TCP/IP stack, a state-transition diagram, an E-R diagram, a linked list, a logic circuit).
Rules: `<svg viewBox="0 0 720 H" role="img" aria-label="...">` with H between 160 and 460; only
`rect`, `line`, `path`, `circle`, `ellipse`, `polygon`, `polyline`, `text`, `g`, `defs`, `marker`,
`title`; no colours of your own: give shapes a class instead: `dg-box` (outlined box), `dg-fill`
(tinted box), `dg-accent` (accent outline), `dg-line` (a line), `dg-dash` (a dashed line),
`dg-text` (text), `dg-small` (small text), `dg-bold` (bold text). Text needs `text-anchor` and
sits inside its box with room to spare (a 14 px letter is about 8 wide: do not overflow). Arrow
heads: define `<marker id="arr-1-1-a" ...><path class="dg-arrow" d="M0,0 L10,5 L0,10 z"/></marker>`
with an id unique to your file (include your spec number) and use `marker-end="url(#arr-1-1-a)"`.
Keep diagrams simple and correct; a wrong diagram is worse than none.

### Interactive blocks

A runnable code box. The student can edit the code and press Run:

```html
<div class="runner" data-lang="python" data-title="Linear search"><pre>items = [4, 8, 15]
print(15 in items)</pre></div>
```

`data-lang` is one of:

- `pseudocode`: Cambridge pseudocode, run by the site's own interpreter. It supports DECLARE
  (INTEGER, REAL, CHAR, STRING, BOOLEAN, DATE, 1D and 2D ARRAY), CONSTANT, `←`, INPUT, OUTPUT,
  IF/THEN/ELSE/ENDIF, CASE OF/OTHERWISE/ENDCASE, FOR/TO/STEP/NEXT, WHILE/ENDWHILE, REPEAT/UNTIL,
  PROCEDURE/ENDPROCEDURE and FUNCTION/RETURNS/RETURN/ENDFUNCTION with BYVAL and BYREF, CALL,
  TYPE/ENDTYPE records with dot access, `+ - * / DIV MOD`, `= <> < <= > >=`, AND OR NOT, `&`,
  the functions LENGTH, LEFT, RIGHT, MID, LCASE, UCASE, TO_UPPER, TO_LOWER, NUM_TO_STR, STR_TO_NUM,
  IS_NUM, ASC, CHR, INT, RAND, and text files with OPENFILE, READFILE, WRITEFILE, CLOSEFILE, EOF.
  Not supported (use a read-only listing or Python instead): CLASS, pointers, sets, random files.
- `python`: Python 3 (standard library only). Use it for OOP, recursion, file handling with
  exceptions, and anything the pseudocode runner cannot do. `input()` works.
- `sql`: SQLite. Put the tables and rows in a first block and the query in a second:
  `<div class="runner" data-lang="sql" data-title="..."><pre class="runner-setup">CREATE TABLE ...; INSERT ...;</pre><pre>SELECT ...</pre></div>`.
  Runnable SQL must be valid SQLite (so no `ALTER TABLE ... ADD PRIMARY KEY`: show that as a listing).
- `web`: a whole small HTML document (it may hold `<style>` and `<script>`, escaped); the page
  shows it live beside the code. For the IT web pages topics.
- `js`: JavaScript; `console.log` output is shown.
- `asm`: the Cambridge assembly language of syllabus 4.2 (LDM, LDD, LDI, LDX, LDR, MOV, STO, ADD,
  SUB, INC, DEC, JMP, CMP, CMI, JPE, JPN, IN, OUT, END, AND, OR, XOR, LSL, LSR; `#n` denary,
  `#Bn` binary, `#&n` hex; labels as `LOOP:` and data as `COUNT: 0` lines). The page steps
  through it showing ACC, IX, PC and memory.

Keep runnable code short (under 30 lines), complete, and printing something that shows the idea.

A ready-made tool, placed with `<div class="cs-widget" data-widget="NAME"></div>`:

| NAME | What the student does | Use in |
|---|---|---|
| `binary` | flips bits; sees denary, hex, two's complement and BCD | number systems |
| `float` | sets mantissa and exponent bits; sees the value and whether it is normalised | floating point |
| `filesize` | sets resolution and colour depth, or sample rate, resolution and time; sees file size | images and sound |
| `rle` | types a string or a row of pixels; sees its run-length encoding | compression |
| `logic` | types a logic expression (A AND NOT B); sees the truth table | logic gates |
| `kmap` | fills a Karnaugh map of 2 to 4 variables; sees the groups and the simplified expression | Boolean algebra |
| `shift` | shifts and masks an 8-bit register (logical, arithmetic, cyclic; AND, OR, XOR) | bit manipulation |
| `parity` | sets bits in a byte or a parity block; sees which bit is in error | data integrity |
| `sort` | steps through bubble sort or insertion sort on a list | sorting |
| `search` | steps through linear or binary search | searching |
| `adt` | pushes and pops a stack, enqueues and dequeues a circular queue, adds to a linked list (arrays and pointers shown) | abstract data types |
| `tree` | inserts into a binary tree; sees in-order, pre-order and post-order traversal | binary trees |
| `rpn` | types an infix expression; sees Reverse Polish and its evaluation on a stack | RPN |
| `ip` | types an IPv4 address and subnet mask; sees the network and host parts in binary | IP addressing, subnetting |
| `hash` | inserts keys into a hash table; sees collisions and where records go | hashing, random files |

Use a widget only on the spec point it belongs to. Do not invent other widget names. On IT pages
the widgets that can apply are `parity` (1.4, parity checks), `filesize` (19.3, bitmap file size)
and `ip` (14, IP addresses), and only if the sub-topic's syllabus text names that idea.

## When you finish

Reply with one line per file written: file name, number of words (roughly), the widgets and
runners used. Then one line listing any syllabus item you were unsure how to cover.
