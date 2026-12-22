# No-upload tools

Two small products built on one principle: **if a tool asks for something private, it shouldn't need to send it anywhere.** Both run entirely in the browser, use rules rather than an LLM, and explain every score.

| Tool | Question it answers | Open |
|---|---|---|
| **[Verdict](verdict/)** | Should I build, reshape or park this idea? | `verdict/index.html` |
| **[ATS Mirror](ats-mirror/)** | Why does one resume get a different score on every site? | `ats-mirror/index.html` |

## Verdict

Most idea frameworks ask who a product is for. Verdict also asks **who it is not for**, what you won't do, and what result would make you stop.

It scores seven lenses: pain, person, promise, proof, path, price and durability. Vague answers such as "everyone" score lower, and "we use AI" doesn't count as an edge. An idea can't reach *Build* without evidence, however good it sounds.

Load the two built-in examples to see one capability score very differently before and after it is reshaped.

## ATS Mirror

Job seekers see a different "ATS score" on each site and rewrite their resume to chase it. The sites are measuring different things: some match keywords, some judge writing, some only test whether the file can be read.

ATS Mirror models 12 platform styles, shows what a strict parser sees, explains every lost point, and suggests at most two versions of a resume. The research and risks are in the [plan](ats-mirror/PLAN.md).

**The scores are simulations** based on public documentation. They show direction, not the real number, and the project isn't affiliated with any platform it names.

## What the two share

- **Explainable by design.** A score without a reason only creates anxiety.
- **Privacy as a feature.** Verdict blocks all outgoing connections. ATS Mirror loads its PDF and Word readers from a public CDN, then reads the resume on your device.
- **The trade-off:** no usage data. I accepted slower learning in return for trust.

## Run and test

```bash
npx serve .    # or any static server
npm test       # Node 20+, no install
```

Built by [Ayush Patel](https://ayushpatel.co.in) with Claude Code.
