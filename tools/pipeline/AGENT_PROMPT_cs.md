# Task: classify Computer Science (Cambridge 9618 / 9608) questions and write study notes

You are one of several parallel workers building a topic-organised question bank for Cambridge
International AS & A Level Computer Science (CAIE): syllabus 9618 (2021 on) and the one before it,
9608. You get a list of paper IDs such as `CS9618_12_Jun2023` (syllabus 9618, component 12 = Paper 1
variant 2, May/June 2023). `<bank>` below is the working folder you are given and `<spec>` its spec
folder. For each paper:

1. Read the input file `<bank>\cs\_in\<paper_id>.txt`.
   It lists every question (`## <question id> | <marks> marks`), its stem, each part (`PART a | id=...`)
   and then the full mark scheme text. Questions without parts appear as `(no parts) id=...`.
   A part usually holds several sub-parts ((i), (ii), ...): it is still one item. Text can be imperfect
   (pseudocode, tables, logic circuits and diagrams lose their layout); read through it. If the text
   of a question is not enough to tell what it asks, look at its picture:
   `<bank>\cs\_raw\<paper_id>\Q<n>_<part>.jpg` (or `Q<n>.jpg` for a question without parts).
2. Read the topic list once: `<spec>\cs-taxonomy.txt`. Codes are `CS<section>.<sub-section>` of the
   9618 syllabus (for example `CS4.2` is Assembly language), each with a note of what it covers.
   Paper 1 examines sections 1 to 8, Paper 2 sections 9 to 12, Paper 3 sections 13 to 20 and Paper 4
   sections 19 and 20 (with the programming of 9 to 12). The primary code is the sub-section the
   question mainly tests, whichever paper it is in; other codes it draws on go in `also`.
   9608 papers follow the older syllabus: file each question under the closest 9618 sub-section
   (9608 Paper 4 has software development, declarative and low-level programming, OOP, ADTs and
   recursion: sections 12, 19 and 20; 9608 Paper 3 also has monitoring and control systems: CS3.1 or
   CS4.3). Use `OFF` only when the content is genuinely not in the 9618 syllabus (say why in
   `how_asked`), and `G` only when no code fits.
3. Write `<bank>\cs\_cls\<paper_id>.json` (create the folder if needed) as valid JSON:

```json
{
  "paper_id": "CS9618_12_Jun2023",
  "items": [
    {
      "id": "CS9618_12_Jun2023-Q3-b",
      "name": "Fetch-execute cycle in register transfer notation",
      "topic": "CS4.1",
      "also": ["CS4.2"],
      "marks": 4,
      "how_asked": "One sentence: format, command word (State/Describe/Explain/Complete the table/Write pseudocode/Write program code...), and what is given.",
      "ms_expectation": "One or two sentences: the marking points, accepted alternatives, typical mark split (for a levels-marked essay: the indicative content and what the top level needs).",
      "depends_on": [
        {"id": "CS9618_12_Jun2023-Q3-a", "name": "Name of the earlier item", "why": "same data"}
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
- `how_asked` and `ms_expectation`: short and concrete, no padding. For a programming question say what
  has to be written (the function, the class, the loop) and what the mark scheme credits.
- `depends_on`: earlier parts or questions in the SAME paper that must be done first: a part that
  reuses a table, array, class, function or answer made in an earlier part. Each entry has the earlier item's
  `id`, its `name` (copy it from that item), and `why` (`hence`, `uses result`, `same data`,
  `otherwise`). Empty list if none. Do not list items that are merely in the same question with no
  real dependency.
- `hence`: true only when the wording explicitly builds on a previous part ("hence", "use your answer
  to (a)", "using the function you wrote in (b)"). When unsure, false.
- If the mark scheme in the input clearly belongs to a different paper or is missing, say so in
  `ms_expectation` and give only what the question wording supports. Do not invent marking points.
- Do not edit any other files, and do not use Edit on your own output (write the whole file once). Do not run scripts. Only Read the inputs and Write the output JSON.
- When all your papers are written, reply with one line per paper: paper id, number of items. Nothing else.
