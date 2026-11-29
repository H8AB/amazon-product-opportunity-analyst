# AI-glasses worked case

**[Open the live HTML report](https://h8ab.github.io/amazon-product-opportunity-analyst/)** · [Download standalone HTML](https://github.com/H8AB/amazon-product-opportunity-analyst/releases/download/v0.1.1/ai-glasses-report.html) · [Download full Excel](https://github.com/H8AB/amazon-product-opportunity-analyst/releases/download/v0.1.1/ai-glasses-data.xlsx) · [Preview](ai-glasses-case/preview.png)

This English case is built from a real Amazon public-page study captured 21–22 November 2026 across US, CA, UK, DE, FR, IT, ES, JP and AU. The public data is normalized and strips raw page bodies and browser sessions. The HTML report opens directly in a browser, including offline after download; its 92 representative product images are embedded. The Excel workbook contains all 1,761 unique product rows with embedded main images, 1,020 detail attempts, 5,046 seller-claim bullets, 3,268 review evidence records, 17 ranking-source observations, 1,258 acquisition-log entries, and analysis sheets for opportunities, site signals, price bands, competition, search terms, feature claims, reviews, risks and decisions.

## Example prompt

The report includes four evidence charts: nine-site camera-glasses entry signals, US price-band distribution, US price versus review barriers, and low-star review themes. A four-step product-experience diagram connects the findings to the proposed capture-to-phone journey. All graphics are embedded and remain visible offline.

> Analyze AI camera glasses across Amazon's nine supported marketplaces. Find one realistic product opportunity, include product images and an Excel sample table, and exclude profit modeling.

Product Research leads because the requested output is a launch decision. Category Market Analysis supplies the six-layer reasoning structure: demand, search, competition, product upgrade, SKU and operating execution. The analyst separates camera glasses from audio-only and AR display products, checks each site's delivery location and currency, and links judgments to observed products. The report leads with the opportunity, target product and entry decision; the workbook holds the detailed evidence. Profit modeling is omitted without reallocating its score.

## Observed result

The run yielded 1,761 unique product records and 1,005 successful details out of 1,760 site-ASIN detail targets. The US camera-glasses sample numbered 67; 39 had a visible monthly purchase label and 42 had fewer than 50 reviews. Of those low-review listings, 20 had a purchase label. The analyst proposed a USD 69.99 everyday camera-glasses concept centered on recording and phone export. These are dated page observations and a product hypothesis, not current demand or guaranteed sales.

Third-party product images are included as research evidence and are not part of the MIT code license. Source links and observation dates are retained in the workbook. Raw page captures and browser profiles stay out of the repository.

## Excel workbook reading guide

Start with **Decision dashboard**, which has four editable charts linked to worksheet data and navigation to the other sheets. The 23-sheet workbook restores the original seven-factor **Opportunity score** and adds **SKU and entry plan**. Read conclusions and product decisions first, then use the complete sample and evidence sheets for filtering and source checks. Product samples contain 34 fields and 1,761 embedded main images; detail attempts contain 15 fields. Headers, row heights, filters, frozen panes, number/date formats and source links are designed for daily research use.

The score is a partial assessment: 32.25 weighted points over 45 assessed weight. Yellow cells are editable analyst scores with rules and evidence alongside them. Missing dimensions stay unassessed and profit is excluded; this is not a score out of 100 or a guaranteed launch outcome.

![Excel decision dashboard](ai-glasses-case/workbook-preview.png)

## Rebuilding this published case

The portable MCP exporter produces draft tables. This published case additionally uses `scripts/design_case_workbook.mjs` with the host-provided `@oai/artifact-tool` and `sharp` runtime for workbook authoring and visual checks. Set `ARTIFACT_WORKSPACE` to the host workspace that resolves those packages and optionally `ARTIFACT_NODE` to that runtime's Node executable. Run `python scripts/build_case.py <private-snapshot-analysis.json>` with openpyxl and Pillow installed. The private snapshot must include its adjacent `assets/sample-images.json`; it is not published. The build refuses to overwrite the designed case with the generic draft when the authoring runtime is absent. Other agent hosts should use their available spreadsheet authoring tools and follow the same delivery standard.
