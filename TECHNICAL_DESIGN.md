# Algebra 1 Honors Final Practice Technical Design

## 1. Architecture and design decisions

This design describes the implementation serving the [public study app](https://evanwritescode.github.io/Algebra1StudyApp/). The product goals, curriculum coverage, and acceptance criteria are in [REQUIREMENTS.md](REQUIREMENTS.md).

The app is a single static page. A Node.js build validates and packages the practice content, a static host delivers the package over HTTPS, and the browser handles navigation, grading, feedback, and progress. A student can open the public link and begin practicing without an account.

```mermaid
flowchart LR
    Q["Test JSON files"] --> B["Node.js build and validation"]
    S["Schema and browser source"] --> B
    B --> A["dist: page, modules, catalog, and tests"]
    A --> H["GitHub Pages"]
    H --> R["Browser practice session"]
    R --> G["Local grading and worked feedback"]
    R <--> L["Browser local storage"]
```

| Decision | Rationale and tradeoff |
| --- | --- |
| Static HTML, CSS, and JavaScript modules | A small interface and a structured question bank can run on a free static host. The browser downloads the answer keys along with the questions, which fits guided practice. |
| One source file per test and a generated catalog | Authors can add tests without touching application code. A new or edited test becomes available when a new build is published. |
| Authored mistake feedback and worked solutions | Students get immediate explanations tied to known misconceptions. The quality of explanations depends on reviewing the question bank and considering plausible wrong answers. |
| Numeric equivalence and single-choice scoring | Fraction and decimal forms can share an answer key. Symbolic equations, intervals, and solution sets use choice items until an explicit symbolic grading contract exists. |
| Browser-local progress | The app avoids accounts and a student-data service. Progress is specific to a browser profile and origin, and clearing site data removes it. |

## 2. Repository and component boundaries

This GitHub repository is the working copy for the public app. The private ChatGPT Site uses a separate checkout and deployment configuration.

| Component | Responsibility |
| --- | --- |
| [tests/](tests/) and [test.schema.json](test.schema.json) | Store original prompts, answer keys, worked steps, response-specific guidance, standards tags, and visual data. |
| [build.mjs](build.mjs) | Discover and validate tests, check references and numeric values, and produce a static deployment directory. |
| [index.html](src/index.html) and [style.css](src/style.css) | Provide the accessible page shell, responsive layout, study controls, and presentation styles. |
| [app.mjs](src/app.mjs) | Load test data, manage practice and review, render visuals and feedback, and restore or write progress. |
| [answers.mjs](src/answers.mjs) | Parse numeric responses, compare values, and grade both response types. The build also uses its numeric parser and comparison function. |
| [serve.mjs](serve.mjs) | Serve the built output on localhost for development, with content types for JavaScript modules and JSON. |
| [checks.test.mjs](checks.test.mjs) and [Pages workflow](.github/workflows/pages.yml) | Check content and grading, exercise test discovery, and build and deploy the public release. |

## 3. Content contract and build pipeline

In a source test document, the top level provides `id`, `title`, `revision`, and `sections`. Each section has its own ID and title and contains at least three questions. The question’s common fields are its ID, skill label, prompt, South Carolina and Common Core alignment, and ordered worked steps. The last authored step should verify the result. Questions and sections appear in their file order. Test selection follows filename order in the generated catalog.

| Variant | Data used by the application |
| --- | --- |
| `type: "choice"` | An array of options with `id` and `text`, the ID of the correct option, and a `feedback` explanation on each incorrect option. |
| `type: "number"` | A numeric answer string, a list of numeric mistake values paired with feedback, and a general `pitfall` for unmatched wrong answers. |
| `visual.kind: "table"` | Column headers and rows of equal width. All cell values are strings, allowing the author to control units and displayed formatting. |
| `visual.kind: "graph"` | Bounds in `[xMin, xMax, yMin, yMax]` order, axis labels, and named series with line or point mode and ordered `[x, y]` coordinates. |

The build follows this sequence.

1. Read the filenames directly under `tests/`, keep `.json` files, and sort by filename with numeric ordering so Test 10 follows Test 9. Require at least one test.
2. Parse each test and validate it against the schema. The dependency-free validator implements the schema keywords used by this project, including the tagged variants and references into `$defs`.
3. Check rules that depend on relationships between fields. These include unique test, section, question, and option IDs in their respective scopes, distinct choice text, a valid correct choice ID, required distractor feedback, parsable and distinct numeric values, rectangular tables, and increasing graph bounds. Report the test file and the relevant field path.
4. After all tests pass validation, copy `src/` and the schema into `dist/`, update `dist/tests/`, remove stale test JSON files from that output directory, and write `dist/catalog.json`. The catalog contains only `{ id, title, file }` entries.

The schema checks the format of a South Carolina indicator, while the initial-test regression check asserts coverage against the full expected list of EOCEP indicators. Mathematical validity, standards fit, usefulness of distractors, and the teaching quality of worked steps require editorial review.

## 4. Browser loading, rendering, and grading

At startup, the app loads `./catalog.json`, populates the test selector, and opens the last selected test if it is still in the catalog. Otherwise it opens the first entry. It fetches the selected document from `./tests/<filename>` and caches it in memory for that page session. Requests use `cache: "no-cache"` so the browser can revalidate content. The module increments a request counter for each test selection and ignores older responses that finish after a newer selection.

For display, the app flattens the selected test’s sections into an ordered question list and retains each question’s section association. The interface has three view states.

- **Practice** renders one question at the saved cursor. Previous and next move through the ordered list. Section navigation jumps to the first unanswered problem in that section, or its first problem once the section is complete.
- **Review** uses the same renderer on the questions missed on the first valid attempt. The review cursor lives in memory and leaves the saved practice cursor intact.
- **Results** calculates accuracy from first-attempt correctness among answered questions. It reports unanswered questions separately and can return the student to practice or review.

The browser renders question and feedback strings via `textContent` or text nodes. It uses native radios, text inputs, and buttons, with labels and visible focus. Tables use column headers. Graphs use a responsive canvas, labeled axes, and a text disclosure for coordinates. Question navigation moves focus to the new prompt. Submission errors return focus to the response control, and a valid submission moves it to the feedback heading.

### Grading flow

1. Read the submitted response and call `grade(question, response)`. The return value is `null` for invalid input or a result with `correct`, displayable `answer`, and optional `reason`.
2. For choice items, match the submitted option ID against the authored options and compare it with the correct ID. For numeric items, normalize the Unicode minus and fraction slash, then parse a signed decimal or a single fraction. Both components and the quotient must be finite, and the denominator must be nonzero. Numeric comparisons use `abs(a - b) <= max(1, abs(a), abs(b)) * 1e-12` for both correctness and mistake matching. This tolerance handles equivalent fractions and decimals. Authors state any rounding requirement in the prompt.
3. For a known wrong numeric answer, select that mistake’s feedback. For another valid wrong number, use the authored pitfall. For a wrong choice, show that option’s feedback. Invalid input shows a format or choice prompt and leaves progress unchanged.
4. On a valid submission, record the latest response. Write `firstCorrect` on the first submission and retain it on retries. A wrong answer opens the full worked solution immediately. A correct answer offers the solution in a disclosure.

## 5. Persistence and failure handling

The app uses the local storage key `algebra-final-practice-v1`. This example shows a student who initially missed the first problem and later entered the correct fraction.

```json
{
  "active": "practice-1",
  "tests": {
    "practice-1": {
      "revision": 1,
      "cursor": "data-1",
      "attempts": {
        "data-1": {
          "response": "3/5",
          "firstCorrect": false
        }
      }
    }
  }
}
```

Progress is written on successful test selection, navigation to a practice problem, and valid answer submission. Unsubmitted edits and the active review or results view are transient. Each question stores one submitted response and one first-attempt flag. The app derives answered counts, scores, and missed lists from those fields.

| Condition | Behavior |
| --- | --- |
| Test revision matches | Restore the saved cursor if its question still exists. Keep only attempts for existing questions whose stored response still parses or refers to a valid choice. |
| Test revision changes | Start fresh progress for that test at its first question. Other tests keep their own state. |
| Storage read, parse, or write throws | Continue with in-memory state for the current page session and show a persistence notice. |
| Catalog or selected test fails to load | Show an error and retry action. |
| Several tabs use the same origin | Each tab holds its own in-memory snapshot. Writes replace the stored snapshot. Simultaneous multi-tab progress is last-write-wins. |
| Network is unavailable | An already-loaded test can still be graded in memory. New documents and reloads depend on host availability and ordinary browser caching. The app has no offline install workflow. |

There are no app analytics or network calls that transmit submitted answers. Static assets and answer keys are public. This architecture is appropriate for self-study and does not provide exam secrecy or cross-device progress.

## 6. Deployment and operation

From the public checkout, use Node.js 24 for local development to match the deployment workflow.

```sh
npm test
npm run build
npm start
```

The last command serves the build at [localhost:4173](http://127.0.0.1:4173/). The static app uses relative URLs for assets and content so it works under the `/Algebra1StudyApp/` project path on GitHub Pages.

The GitHub Pages source is **GitHub Actions**. A push to `main` or a manual workflow run starts the deployment. The build job uses Node.js 24, runs the content and grader tests, builds `dist/`, and uploads the Pages artifact. On success, the deploy job publishes that artifact through the `github-pages` environment. It receives Pages and OIDC write permissions. The build job uses read access to repository contents. Deployments share one concurrency group so a newer run can supersede an older one.

When updating questions, edit the JSON. Give individually replaced questions new IDs to invalidate only their old attempts. Increase `revision` when the entire test should start fresh. Review the generated catalog, commit the source change, and confirm that Actions publishes successfully. To roll back a faulty release, revert the source commit and let the same workflow deploy the corrected build. Keep the revision behavior in mind when rolling back a change that reset student progress.

The existing private ChatGPT Site remains a separate static deployment. Its host manifest points at the same output directory convention. GitHub Pages releases use the public checkout and do not depend on ChatGPT Sites.

## 7. Verification and extension points

- **Automated checks** cover supported numeric forms and invalid input, all 420 keyed answers, all authored distractors, and a fixture that discovers an extra test and rejects an invalid correct-choice reference. The checks verify numeric catalog ordering, all 31 curriculum indicators on each 40-question form, and the suffix and four distinct numeric options on forms 7–12.
- **Browser checks** exercised entry and error feedback, keyboard submission, correct retries with first-attempt results, section and test changes, review, restoration after reload, and a narrow mobile layout.
- **Release checks** include loading the public app and catalog without credentials and confirming that every test listed in the catalog can be fetched directly.
- **Adding tests** uses the existing schema, grader, and build. Introducing a new answer or visual type requires coordinated changes to the schema, validator, rendering or grading logic, and tests. Changing the persisted state format requires an explicit compatibility decision for existing saved attempts.
