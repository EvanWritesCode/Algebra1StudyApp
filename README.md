# Algebra 1 Honors Final Practice

Twelve untimed practice tests for Wando High School Algebra 1 Honors. Tests 1–3 have 20 questions each and mix calculations with contextual problems. Tests 4–6 have 40 questions each, with 24 numeric-entry and 16 choice items. Tests 7–12 have 40 questions each with four numeric choices per question. The **Honors Core Review** forms 10–12 are the starting point for students who want more practice with familiar calculations and short graph or table questions. Each 40-question form covers all 31 South Carolina EOCEP blueprint indicators.

The student can practice in any order, get worked feedback immediately, and review missed questions. First-try scores and the active problem live in browser storage on the device and site address being used.

## Run locally

From this directory, run `npm run build` and then `npm start` with Node.js 22 or newer. Open [the local preview](http://127.0.0.1:4173/). The build is dependency-free. `npm test` checks the questions and how the build handles new or invalid test files.

## Add a test

1. Copy one of the files in [tests](tests) as a starting point. Give the file and test a unique name and use a new top-level `id`. The [JSON Schema](test.schema.json) documents the supported fields. The `$schema` field in each file enables editor validation.
2. Add sections with at least three questions each. Keep section IDs unique within a test and question IDs unique across that test. Use `choice` for a single selected answer and `number` for a numeric answer such as `"3/4"` or `"0.75"`. For questions asking for a rounded value, put the rounding instruction in the prompt and store the result at that precision.
3. Put each question’s supporting standard codes in `sc` and `cc`. Give every distractor or recognized wrong number specific feedback. Use the numeric `pitfall` for other wrong answers. Write the steps in teaching order and end with a check. Use the optional `visual` field for labeled tables or coordinate graphs.
4. Run `npm run build`. It validates every test and copies the files and generated catalog to `dist/`. Push to `main` to rebuild and publish through GitHub Actions. Give individually replaced questions new IDs to retain attempts on unchanged questions. Increase the test’s `revision` when progress for the entire test should start fresh.

## GitHub Pages settings

In the repository’s **Settings → Pages**, set **Source** to **GitHub Actions**. Run **Deploy Algebra 1 practice to GitHub Pages** in the **Actions** tab if the initial deploy ran before Pages was enabled.

The built-in questions follow the [South Carolina EOCEP blueprint](https://ed.sc.gov/tests/tests-files/eocep-files/eocep-algebra-1-blueprint/) and [South Carolina Algebra 1 standards](https://ed.sc.gov/instruction/standards/mathematics/standards/printable-algebra-1-standards-for-eocep/), cross-checked against the [Common Core traditional Algebra I pathway](https://web.ped.nm.gov/wp-content/uploads/_legacy/2025/04/CCSSI_Mathematics_Appendix_A.pdf#page=16). [Wando’s Program of Studies](https://wandohigh.ccsdschools.com/about-us/program-of-studies) identifies Algebra 1 as an EOC course.
