# Task: classify IT (Cambridge 9626) questions and write study notes

You are one of several parallel workers building a topic-organised question bank for Cambridge
International AS & A Level Information Technology (CAIE, syllabus 9626). You get a list of paper IDs
such as `IT9626_11_Jun2023` (component 11 = Paper 1 variant 1, May/June 2023). Components 11 to 13
are Paper 1 (Theory), 02 is Paper 2 (Practical), 31 to 33 are Paper 3 (Advanced Theory) and 04 is
Paper 4 (Advanced Practical). `<bank>` below is the working folder you are given and `<spec>` its
spec folder. For each paper:

1. Read the input file `<bank>\it\_in\<paper_id>.txt`.
   It lists every question (`## <question id> | <marks> marks`), its stem, each part (`PART a | id=...`)
   and then the full mark scheme text. Questions without parts appear as `(no parts) id=...`.
   A part usually holds several sub-parts ((i), (ii), ...): it is still one item. Text can be imperfect
   (tables, flowcharts, screenshots and diagrams lose their layout); read through it. If the text of a
   question is not enough to tell what it asks, look at its picture:
   `<bank>\it\_raw\<paper_id>\Q<n>_<part>.jpg` (or `Q<n>.jpg` for a question without parts).
2. Read the topic list once: `<spec>\it-taxonomy.txt`. Codes are `IT<topic>.<sub-topic>` of the
   current 9626 syllabus (for example `IT5.2` is Malware), each with a note of what it covers.
   Paper 1 examines topics 1 to 11 and Paper 3 topics 12 to 21; Paper 2 tasks are set on topics 8 to
   11 and Paper 4 tasks on topics 17 to 21 (sometimes with spreadsheet or database work from 8 to
   10). The primary code is the sub-topic the question mainly tests, whichever paper it is in; other
   codes it draws on go in `also`.
   Papers before 2025 follow earlier versions of the syllabus, whose topics were numbered and grouped
   differently: file each question under the closest current sub-topic by its content, not by any
   old topic number. Use `OFF` only when the content is genuinely not in the current syllabus (for
   example health and safety at a workstation; say why in `how_asked`), and `G` only when no code
   fits.
   In a practical paper (02, 04) each task is one item, or one item per part where it has parts.
   File it under the skill it mainly asks for (a spreadsheet model: IT8 or IT9; a database: IT10;
   video or audio: IT11; mail merge: IT18; graphics: IT19; animation: IT20; a web page with
   JavaScript: IT21; charts and data analysis: IT17 or IT8.4). An opening task that only says which
   files are supplied and how to save the work still gets an item (`topic` of the task that
   follows it).
3. Write `<bank>\it\_cls\<paper_id>.json` (create the folder if needed) as valid JSON:

```json
{
  "paper_id": "IT9626_11_Jun2023",
  "items": [
    {
      "id": "IT9626_11_Jun2023-Q1-b",
      "name": "Misuse of intercepted unencrypted data",
      "topic": "IT1.3",
      "also": ["IT5.1"],
      "marks": 3,
      "how_asked": "One sentence: format, command word (State/Describe/Explain/Discuss/Evaluate/Complete the table/Draw the flowchart/Create the query...), and what is given.",
      "ms_expectation": "One or two sentences: the marking points, accepted alternatives, typical mark split (for a levels-marked answer such as Discuss or Evaluate: the indicative content and what the top level needs).",
      "depends_on": [
        {"id": "IT9626_11_Jun2023-Q1-a", "name": "Name of the earlier item", "why": "same data"}
      ],
      "hence": false
    }
  ]
}
```

Rules:
- Exactly one item per id in the input: every PART id, or the question id for `(no parts)` questions. Use the ids exactly.
- `name`: at most 8 words, descriptive, distinct within the paper.
- `topic`: one primary code. `also`: 0-3 secondary codes. `marks`: the marks for that part: the sum of
  the boxes at the right (e.g. `[2]` + `[2]` + `[1]` = 5) for its sub-parts, else the question's
  marks for a question without parts, else null. The parts of a question add up to its total.
- `how_asked` and `ms_expectation`: short and concrete, no padding. For a practical task say what has
  to be produced (the query, the formula, the animation, the merged letters), that it needs the
  paper's source files, and what the mark scheme credits.
- `depends_on`: earlier parts or questions in the SAME paper that must be done first: a part that
  reuses a table, file, model or answer made in an earlier part or task. Each entry has the earlier
  item's `id`, its `name` (copy it from that item), and `why` (`hence`, `uses result`, `same data`,
  `otherwise`). Empty list if none. Do not list items that are merely in the same question with no
  real dependency.
- `hence`: true only when the wording explicitly builds on a previous part ("hence", "use your answer
  to (a)", "using the query you created in task 2"). When unsure, false.
- If the mark scheme in the input clearly belongs to a different paper or is missing, say so in
  `ms_expectation` and give only what the question wording supports. Do not invent marking points.
- Do not edit any other files, and do not use Edit on your own output (write the whole file once). Do not run scripts. Only Read the inputs and Write the output JSON.
- When all your papers are written, reply with one line per paper: paper id, number of items. Nothing else.
