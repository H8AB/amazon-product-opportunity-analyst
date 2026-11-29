---
name: amazon-product-opportunity-analyst
description: Analyze Amazon product and category opportunities from real marketplace pages; choose product research, category analysis, or a blend, then deliver sourced HTML and Excel.
metadata:
  display_name: Amazon产品机会分析师
  display_name_en: Amazon Product Opportunity Analyst
  version: 0.1.1
  author: H8AB
---

# Amazon Product Opportunity Analyst

Turn a seller's natural-language question into a traceable product or category decision. Use the bundled `amazon_local` MCP for Amazon public-page acquisition and durable records. The host agent interprets the question, chooses the framework, inspects complete evidence, and writes the final business judgment. A fixed report generator is a draft, never proof that category-specific recommendations are correct.

## Choose the analysis path

Read [frameworks](references/frameworks.md) and honor an explicit user choice.

- **Product launch or selection:** use Product Research as the lead framework: demand, competition, pricing, review barrier, opportunity ranking, target product, SKU, risks and Go/No-Go.
- **Category, bestseller or operating strategy:** use Category Market Analysis as the lead: demand, search, competition, product upgrade, SKU and operating execution. Each layer should state a judgment, evidence, business implication and action.
- **Full opportunity study:** combine both. Product Research defines the report and decision sections; the six-layer category framework structures the reasoning. Merge overlapping findings instead of repeating them.

Apply user exclusions throughout. For example, if the user excludes profit, omit profit sheets and calculators, leave that score unassessed and do not redistribute its weight.

## Research workflow

Before creating or revising any report, read and apply [report reading and visual standard](references/report-experience.md). Treat its reading path, visual reasoning, Excel decision-workbook design, evidence access and rendered acceptance as delivery requirements. A chart count alone does not satisfy the visual requirement.

1. Identify the product/category, intended decision, marketplaces, target customer, requested depth, deliverables and exclusions. Infer routine defaults from context. State the selected path.
2. Call `amazon_capabilities` first. Confirm site coverage, latest verification and tool limits. Use one isolated session per marketplace. Configure delivery location and verify actual currency before treating prices as comparable. Translate search intent into local-language keyword groups. Use only category or ranking URLs actually observed for that marketplace.
3. Launch a bounded, persisted research run with `amazon_research_start`; inspect status, resume interruptions when appropriate, and use specific category/ranking/detail tools for sources outside the research run. Set `detailMode` to `all` only when every observed ASIN warrants a detail visit; it does not mean every Amazon product. Keep source artifact IDs and timestamps. Stop a page route on a real challenge, login requirement or rate limit.
4. Read the complete saved data, following all record and artifact continuations. Check per-site page coverage, deduplication, detail success, delivery/currency evidence, image availability, seller claims and review provenance. Treat the visible “bought in past month” text as a lower-bound signal, never official sales. Reviews are cumulative, not product age. Do not compare prices across currencies without a stated conversion basis.
5. Generate the MCP's draft HTML/Excel/JSON, then review the category fit. The original local AI-glasses case has custom classification and narratives. For any other category, define its own product clusters, buyer jobs, price bands, unmet needs, specifications and decision thresholds from that run's evidence. Rewrite the draft when its fixed narrative does not fit. Put the opportunity, product definition and entry decision first; place raw samples, pictures, links, dates and acquisition gaps in the evidence section.
6. Deliver standalone HTML and Excel unless the user requests otherwise. Verify offline HTML, readable desktop/mobile layout, actual main images in the sample table, workbook formulas and source links. Connect every material conclusion to marketplace, ASIN/page, capture time and denominator. Report captured scope and access limits without presenting a sample as the entire market.

See [MCP setup and evidence rules](references/mcp-and-evidence.md) and [worked examples](examples/README.md). The public MCP's English report is a portable baseline; the host agent supplies category-specific analysis. No external model API key is required: Codex, Claude Code or WorkBuddy provides the reasoning, and the MCP provides data.
