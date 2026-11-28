# Amazon Product Opportunity Analyst

**Amazon产品机会分析师** turns a seller's question into a sourced Amazon product or category opportunity study. The agent selects **Product Research** for product-launch decisions, **Category Market Analysis** for category/search/operating strategy, or blends both. The included local MCP collects public Amazon pages; the host agent reviews evidence and writes the decision.

English is the default for this public skill, guide, baseline HTML and workbook. The original local Chinese AI-glasses study is the [worked case](examples/README.md), not a general prediction model. **[Open the AI-glasses report](https://h8ab.github.io/amazon-product-opportunity-analyst/)** · [Download standalone HTML](https://github.com/H8AB/amazon-product-opportunity-analyst/releases/download/v0.1.1/ai-glasses-report.html) · [Download full Excel](https://github.com/H8AB/amazon-product-opportunity-analyst/releases/download/v0.1.1/ai-glasses-data.xlsx) · [Report preview](examples/ai-glasses-case/preview.png). Read [SKILL.md](SKILL.md) and [frameworks](references/frameworks.md) before a live study.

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
| WorkBuddy | [Download the latest skill ZIP](https://github.com/H8AB/amazon-product-opportunity-analyst/releases/tag/v0.1.1) or run `python3 scripts/package_skill.py`, then import it in Skills → Add Skill → Upload Skill. | Add and enable a local stdio MCP connector for the workspace. |

Start a new agent session after setup. Skill upload alone does not install the MCP runtime. [Exact config shape and verification](docs/INSTALL.md). Host setup references: [Codex](https://developers.openai.com/plugins/concepts/skills), [Claude Code](https://code.claude.com/docs/en/skills), [WorkBuddy](https://open.workbuddy.cn/en/docs/skill).

## Evidence and example

The original local AI-glasses run (21–22 November 2026) collected 1,761 unique product records across nine sites and successfully read 1,005 of 1,760 site-ASIN detail targets. The analyst proposed a US everyday camera-glasses concept at USD 69.99. The public case now includes all 1,761 normalized product records, 1,020 detail attempts, 3,268 review evidence records, 17 ranking-source observations, 1,258 acquisition-log entries, nine-market analysis, 92 illustrated products in standalone HTML, and embedded main images for every product row in Excel. These are dated page observations and a product hypothesis, not current demand or guaranteed sales. The case excludes raw captured pages and browser profiles. Third-party product images are included only as research evidence; they are not covered by the repository's MIT code license.

Live runs save HTML, Excel and JSON under a local `amazon-research-reports/<run-id>/` directory adjacent to `mcp/` by default. `completed` means bounded collection steps ended; inspect per-site status and stop reasons before using a report.

## Development

Run `npm test` inside `mcp/` and `python3 scripts/check_package.py` at the repository root. Code is [MIT licensed](LICENSE). This independent community project is not affiliated with Amazon. Keep browser sessions, credentials, private business records and downloaded product images out of public repositories.

Report design follows the [reading and visual standard](references/report-experience.md): a decision-led opening, visual evidence, an annotated product blueprint, a market sequence, and expandable source detail. The skill requires rendered desktop and phone acceptance before delivery.
