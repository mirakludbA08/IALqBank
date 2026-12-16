# Task: classify Information Technology IAL questions and write study notes

You are one of several parallel workers building a topic-organised question bank for Pearson Edexcel
International A Level (IAL) Information Technology (units WIT11 to WIT14). You get a list of paper IDs.
`<bank>` below is the working folder you are given (on the first computer, `D:\IAL-drive-papers\bank`;
the spec files are in `<bank>\spec` or `D:\IAL-drive-papers\spec`). For each paper:

1. Read the input file `<bank>\it\_in\<paper_id>.txt`.
   It lists every question (`## <question id> | <marks> marks`), its stem, each part (`PART a | id=...`)
   and then the full mark scheme text. Questions without parts appear as `(no parts) id=...`.
   A part usually holds several sub-parts ((i), (ii), ...): it is still one item. Text can be imperfect
   (code listings, tables and diagrams lose their layout); read through it. If the text of a question
   is not enough to tell what it asks, look at its picture: `<bank>\it\_raw\<paper_id>\Q<n>_<part>.jpg`
   (or `Q<n>.jpg` for a question without parts).
2. Read the spec once: `<spec>\it-taxonomy.txt` (every code) and, for the unit your papers are in,
   `<spec>\it-spec-unit<N>.txt` (the specification's own wording under each numbered part).
   Codes are `IT<topic>.<part>` (for example `IT2.1` is Topic 2 part 2.1). The units are:
   WIT11 = Topics 1 to 6, WIT12 = Topics 7 to 11 (HTML, CSS, JavaScript; a practical paper),
   WIT13 = Topics 12 to 16, WIT14 = Topics 17 to 19 (relational databases; a practical paper).
   The primary code is normally one of the paper's own unit; a code from another unit can go in
   `also`. Use `G` only when no code fits (say why in `how_asked`).
3. Write `<bank>\it\_cls\<paper_id>.json` (create the folder if needed) as valid JSON:

```json
{
  "paper_id": "WIT11_Jun2023",
  "items": [
    {
      "id": "WIT11_Jun2023-Q3-b",
      "name": "Operating system managing peripherals and processes",
      "topic": "IT3.2",
      "also": ["IT1.1"],
      "marks": 4,
      "how_asked": "One sentence: format, command word (State/Describe/Explain/Discuss/Write code...), and what is given.",
      "ms_expectation": "One or two sentences: the marking points, accepted alternatives, typical mark split (for a levels-marked essay: the indicative content and what the top level needs).",
      "depends_on": [
        {"id": "WIT11_Jun2023-Q3-a", "name": "Name of the earlier item", "why": "same data"}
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
  the brackets at the right (e.g. `(2)` + `(2)` + `(1)` = 5) for its sub-parts, else the question's
  marks for a question without parts, else null. The parts of a question add up to its total.
- `how_asked` and `ms_expectation`: short and concrete, no padding. For the practical papers say what
  has to be built or changed (the page, the query, the form) and what the mark scheme credits.
- `depends_on`: earlier parts or questions in the SAME paper that must be done first: a part that
  reuses a file, table, query or answer made in an earlier part. Each entry has the earlier item's
  `id`, its `name` (copy it from that item), and `why` (`hence`, `uses result`, `same data`,
  `otherwise`). Empty list if none. Do not list items that are merely in the same question with no
  real dependency.
- `hence`: true only when the wording explicitly builds on a previous part ("hence", "use your answer
  to (a)", "using the query you made in (b)"). It is rare in IT: when unsure, false.
- If the mark scheme in the input clearly belongs to a different paper or is missing, say so in
  `ms_expectation` and give only what the question wording supports. Do not invent marking points.
- Do not edit any other files, and do not use Edit on your own output (write the whole file once). Do not run scripts. Only Read the inputs and Write the output JSON.
- When all your papers are written, reply with one line per paper: paper id, number of items. Nothing else.
