# Amazon Product Opportunity Analyst

**Amazon产品机会分析师** turns a seller's question into a sourced Amazon product or category opportunity study. The agent selects **Product Research** for product-launch decisions, **Category Market Analysis** for category/search/operating strategy, or blends both. The included local MCP collects public Amazon pages; the host agent reviews evidence and writes the decision.

English is the default for the skill, guide, report and workbook. Read [SKILL.md](SKILL.md) and [frameworks](references/frameworks.md) before a live study.

## Try a 30-listing US example in Chinese

[WorkBuddy 中文版](platforms/workbuddy-zh/h8ab-amazon-product-opportunity-analyst-zh/README.zh-CN.md) · [30 款历史样本汇总](platforms/workbuddy-zh/h8ab-amazon-product-opportunity-analyst-zh/references/us30.md)

Download the Chinese ZIP from [the WorkBuddy v0.1.5 release](https://github.com/H8AB/amazon-product-opportunity-analyst/releases/tag/workbuddy-v0.1.5). Ask whether $69.99 is worth testing. The included November 22, 2026 example works without a live connection. Request a one-page comparison to see price bands offline. Full illustrated reports and live collection remain separate options. The English package below is unchanged.

To build the Chinese package, run `python3 scripts/package_zh.py`. To test it, run `python3 -B scripts/test_brief.py`.

## Open the AI glasses study offline

**Hold the US launch and test the recording workflow.** In the November 2026 sample, monthly labels appeared on 20 of 42 listings below 50 ratings or reviews, compared with 19 of 25 in the higher-count group. That difference challenges an easy-entry thesis. It cannot establish sales.

1. On the [report.html file page](examples/ai-glasses-case/report.html), choose **Download raw file**. GitHub may show the HTML source.
2. Download [data.xlsx](examples/ai-glasses-case/data.xlsx) the same way. Keep both names and save the files together.
3. Open the downloaded HTML locally. Expand coverage and source checks for the limits. Use **Excel workbook** or open the adjacent file to inspect the formulas.

No installation or live connection is needed to read these two files. The [illustrated guide and calculations](examples/README.md) explain the aggregate inputs. This public edition uses original diagrams and summaries. Detailed private research workbooks can contain additional evidence when permitted.

## Capabilities

- Nine marketplace browser sessions: US, CA, UK, DE, FR, IT, ES, JP and AU. Each has separate delivery and currency validation.
- Search, observed category/ranking pages, product details, available reviews, raw artifact records and durable research runs.
- ASIN deduplication, within-site price bands, review barriers, keyword overlap and visible purchase-label signals.
- Source-linked opportunity, target product, SKU, risk and Go/No-Go analysis, adapted to the user's question.
- Standalone English HTML, Excel with captured main images, and analysis JSON. The public report generator is a baseline; the agent rewrites category-specific judgments when needed.

Public pages do not provide exact Amazon sales, total market share, conversion, supplier costs or verified product performance. Access challenges can limit coverage; the run records them.

## Quick start

Install Node.js 22+, Python 3.9+ and Google Chrome. Then:

```bash
cd mcp
npm ci
python3 -m pip install -r requirements.txt
node scripts/service.mjs status
```

Register a **stdio** MCP server named `amazon_local` with command `node` and the absolute path to `mcp/src/mcp.mjs` as its argument. Set `AMAZON_DATA_DIR` to a private local directory if desired. The MCP starts its localhost worker on demand. Ask your agent to call `amazon_capabilities` to verify the connection.

> Use Amazon Product Opportunity Analyst to assess camera glasses in Amazon US and UK. Find one realistic product gap and deliver HTML and Excel with product images. Exclude profit modeling.

The agent should configure and validate each marketplace, start a bounded run, inspect saved source data and coverage, then produce the report. See the [AI-glasses worked case](examples/README.md).

## Install in an agent

| Host | Skill installation | MCP connection |
| --- | --- | --- |
| Codex | Copy `SKILL.md`, `references/` and `examples/` into `~/.codex/skills/amazon-product-opportunity-analyst/` or a project skill folder. | Register `amazon_local` as local stdio MCP. |
| Claude Code | Copy the same files to `.claude/skills/amazon-product-opportunity-analyst/` or `~/.claude/skills/`. | Register the same local stdio MCP. |
| WorkBuddy | From the repository, run `python3 scripts/package_skill.py`, then import it in Skills → Add Skill → Upload Skill. | Add and enable a local stdio MCP connector for the workspace. |

Start a new agent session after setup. Skill upload alone does not install the MCP runtime. [Exact config shape and verification](docs/INSTALL.md). Host setup references: [Codex](https://developers.openai.com/plugins/concepts/skills), [Claude Code](https://code.claude.com/docs/en/skills), [WorkBuddy](https://open.workbuddy.cn/en/docs/skill).

## Evidence and example

The study covers 21–22 November 2026 UTC. One later identity check on 20 December 2026 did not establish a historical price. The [aggregate inputs](examples/ai-glasses-case/analysis.json) support recalculating ratios, differences and overlap. Listing-level records, seller text, third-party images, customer records and logs are excluded. Earlier release assets predate this public edition.

Local runs may produce sensitive evidence. Keep full research folders private. A completed collection run says nothing about product performance or permission to redistribute its contents.

## Development

Run `python3 -B scripts/check_package.py` from the repository root for the public case checks. The MCP tests run separately under `mcp/`. To regenerate both HTML entries from the reviewed aggregate file, run `python3 -B scripts/build_case.py --html-only`. Full workbook authoring also requires an existing Node environment with `@oai/artifact-tool` available to the builder. Readers do not need these tools.

Code is [MIT licensed](LICENSE). This independent community project is not affiliated with Amazon. See the [report design standard](references/report-experience.md) for full local research reports. For public distribution, use only material you are entitled to share.
