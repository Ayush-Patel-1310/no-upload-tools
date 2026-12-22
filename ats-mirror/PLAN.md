# ATS Mirror: one upload, every ATS score

**Plan v1 · 29 Nov 2026 · Goal: live today**

## 1. The problem

One resume gets different "ATS scores" on Naukri, Enhancv, Jobscan, Indeed and others, and bolding a few words can move the number. Candidates can't tell which score to trust or which resume to send where.

## 2. What the research says

These sites are not measuring the same thing.

| Platform | What it actually measures | Needs a JD? | Source quality |
|---|---|---|---|
| **Jobscan** | Keyword overlap with one JD. Hard skills count most, then job title, education and soft skills. Word count and metrics are not counted. Target 75%. | Yes | Documented |
| **Resume Worded** | Writing quality from 20+ checks, each out of 10, weighted: impact, brevity, style, sections, soft skills. Target 85+. | No | Documented |
| **Enhancv** | Parse rate minus issues found (27 checks in 7 categories). Its own FAQ says "there's no such thing as an ATS score". | Optional | Documented |
| **Naukri** | Profile completeness, key-skill count, keywords and freshness. Above 90% is the advised target. | No | Partly documented |
| **LinkedIn** | "X of Y skills match": exact skill names on your profile against the job's skills. | Yes | Documented |
| **Workday** (~40% of the Fortune 500) | Parses into form fields. Columns, tables and header/footer contact details often fail. Ranking only with the HiredScore add-on (grades A–D). | For ranking | Mostly third-party |
| **Taleo / Oracle** | Strictest legacy parser: literal keywords, standard headings, single column. Knockouts come from screening questions. | Yes | Third-party |
| **iCIMS / SAP SuccessFactors** | Textkernel-class parser that handles simple columns, plus a skills-based "Role Fit" or stack ranking. | Yes | Documented (SAP) |
| **Greenhouse / Lever** | No auto-reject; humans review. Parse fails on graphics, tables, columns, header contact details, letter-spaced text and files over 2.5 MB. | No | Documented |
| **Indeed** | Parses into profile fields. No visible score; failures show up as blank or garbled fields. | No | Inferred |
| **Zoho Recruit (Zia)** | Base score adjusted by skills. A missing *primary* skill disqualifies the candidate. | Yes | Documented |

**Why bold changes scores.** Some PDF generators fake bold by drawing each letter twice. Naive extractors then read "Python" as "PPyytthhoonn", so the keyword disappears. Robust parsers remove the duplicates; naive ones don't. Bold text can also be mistaken for a section heading.

**Conclusion.** Every system has two layers:
1. A **parse layer**: can it read the file? Layout matters here.
2. A **ranking layer**: how does it score what it read? Keywords and content matter here.

The platforms differ in parser strictness, whether they need a JD, and their category weights. ATS Mirror models exactly those three settings per platform.

## 3. What we are building (v1, today)

1. **Upload** a PDF, DOCX or TXT resume. The JD and target title are optional, but needed for match-type scores.
2. **Shared extraction** runs in the browser (pdf.js, mammoth, JSZip). It detects columns, tables, text boxes, images, header/footer contact details, faux-bold duplicates, icon glyphs, fonts, letter-spacing, sections, dates, contact fields, bullets, action verbs, metrics, pronouns and buzzwords.
3. **12 platform profiles.** Each one has:
   - a parser quality (strict, modern or lenient), which decides what text it "sees";
   - its own weighted checks, plus caps or knockouts where the platform has them.

   Scores are deterministic, and every point lost is explained.
4. **Spread view** shows the lowest and highest score and why they differ.
5. **"What the parser sees"** shows the text a strict parser actually gets.
6. **Two-version recommendation.** Platforms are grouped as:
   - **Version A, "Parser-safe"**: Workday, Taleo, iCIMS, SuccessFactors, Indeed, Naukri, Zoho.
   - **Version B, "Impact/keyword"**: Jobscan, Resume Worded, Enhancv, LinkedIn, Greenhouse/Lever.

   Each version gets a concrete edit list. If both groups score 80 or more, the tool says one resume works everywhere.
7. **Download** an auto-built single-column ATS-safe DOCX and TXT from the parsed content.

**Stack:** a static site on Vercel with no backend. Resumes never leave the browser.

## 4. Risks and how we handle them

| # | Risk / issue | Impact | Resolution |
|---|---|---|---|
| 1 | Real algorithms are proprietary, so our numbers won't exactly match theirs. | Trust | Label every score as "modeled on public documentation", show the rule behind each deduction, and treat scores as *direction*, not truth. v2 adds a calibration loop: users enter the real score they got, and we fit the weights. |
| 2 | Trademark / affiliation claims. | Legal | Names appear only for comparison (nominative use), with a visible "Not affiliated" disclaimer. No logos. Profiles are labelled "Workday-style". |
| 3 | Scraping or automating the real platforms to get scores. | ToS ban, legal | Not done. Simulation only. |
| 4 | Resume privacy (PII). | Trust, DPDP / GDPR | All parsing runs client-side. Nothing is uploaded, no analytics on content, and this is stated in the UI. |
| 5 | Browser PDF parsing misses layout nuance. | Accuracy | Use pdf.js positions and font names, and show the parser view so users can see it themselves. Scanned PDFs are flagged as unreadable. |
| 6 | Keyword matching without a JD is weak. | Accuracy | JD-dependent profiles show "needs JD" and score only the parse and searchability parts. A built-in skill dictionary covers the generic case. |
| 7 | Users game keywords (stuffing). | Quality | Density checks penalise stuffing, and the advice is to place keywords naturally. |
| 8 | Knockout questions decide most real rejections. | Expectation | Say plainly that layout fixes don't beat screening questions. |
| 9 | Same-day launch means bugs. | Quality | Test against sample PDFs (single-column, two-column, faux-bold) and DOCX before deploying. v1 is a free beta with a feedback link. |
| 10 | Platforms change their rules. | Drift | Each profile's rules live in one config object, versioned and dated, so they're easy to update. |

## 5. Roadmap

- **Today (v1):** 12 profiles, spread view, parser view, two-version plan, ATS-safe DOCX, live on Vercel.
- **v1.1:** calibration loop (users submit real scores), LLM rewrite of bullets for Version B, Hindi UI.
- **v2:** a template gallery tuned per group, a Chrome extension that tells you which version to attach on each job page, and paid "Fix it for me".

*Scores are simulations based on public documentation and widely reported behaviour. ATS Mirror is not affiliated with any platform named.*
