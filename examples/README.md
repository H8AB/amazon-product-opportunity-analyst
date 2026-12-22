# AI glasses · public research example

**Test whether a first-time wearer can find a recording on a phone without help. Hold launch.** The evidence supports a small comparison before any commitment to inventory.

[HTML file](ai-glasses-case/report.html) · [Excel workbook](ai-glasses-case/data.xlsx) · [Aggregate inputs](ai-glasses-case/analysis.json)

Use **Download raw file** on the HTML and workbook pages. Save them together as `report.html` and `data.xlsx`. Open the saved HTML in a browser. The workbook opens directly in Excel. Both are self-contained and work offline.

![Opening view of the aggregate report](ai-glasses-case/preview.png)

## Example prompt

> Compare the opportunity for camera glasses across nine Amazon marketplaces. Focus on the US, show what could overturn the recommendation, and give me a report and a spreadsheet. Use only cleared material in the shareable version.

For an ordinary product such as a travel mug, start with one customer task, such as closing the lid with one hand. Compare it with similar products and keep unclear features unclassified. This example illustrates the method without claiming a result for mugs.

## Source and decision audit

The archive contains public Amazon search, product and review observations from 21 November 2026 15:16:52 UTC to 22 November 2026 15:44:24 UTC. The study counted 1,761 rows and 1,760 distinct site–product pairs. A German pair appeared twice. Successful detail checks covered 1,005 distinct pairs. US pricing uses the original domestic camera group in one delivery area and currency. Site coverage reflects how the study was collected.

| US group | Listings | Monthly label | Share | Median USD |
| --- | ---: | ---: | ---: | ---: |
| Below 50 ratings or reviews | 42 | 20 | 47.6% | 85.24 |
| At least 50 | 25 | 19 | 76.0% | 59.99 |
| Original group | 67 | 39 | 58.2% | 66.99 |
| Successful detail only | 65 | 38 | 58.5% | 66.49 |
| Two ambiguous cases excluded | 65 | 38 | 58.5% | 68.98 |
| No Black Friday badge | 34 | 24 | 70.6% | 69.49 |

The two count groups partition the original 67. The last three rows are separate sensitivity checks. They overlap. The coverage gap is 100 × (19/25 − 20/42), or 28.4 percentage points. Count each labelled listing once. A missing label leaves purchase activity unknown. Counts do not establish product age or entry difficulty. The sample cannot establish sales, demand, conversion or profit.

- **Product definition.** A phone shutter control or voice recorder alone does not demonstrate an onboard camera. Removing both ambiguous listings changes the price distribution.
- **Price.** One observed search price of USD 51.99 conflicted with a detail offer of USD 81.99. The paid price is unknown. The only exact USD 69.99 listing had an unsuccessful detail check. That concept price needs an independent willingness-to-pay test.
- **Identity only.** Skydive 浏览器观察（2026-12-20） matched one product by title and image. The default destination in China was unavailable and no price was visible. This check cannot substantiate the historical price or any group result.
- **Review scope.** Among 3,268 distinct reviews from eight non-US sites, 714 had at most three stars. Recording and file tags occurred in 184 records and connection tags in 181. The overlap was 76, giving 184 + 181 − 76 = 289 records with either tag. The camera subset had 320 low-star records and 163 with either tag. Mentions do not demonstrate defects or US prevalence.

## Reading the workbook

![Decision worksheet with calculated shares](ai-glasses-case/workbook-preview.png)

Start with **Decision**, then use **Prices** to compare exclusions, **Coverage** to inspect sampling across sites and **Evidence** to check overlap. Blue numbers are historical aggregate inputs. Formula cells calculate ratios, differences, overlap and totals. Reported medians use half-up rounding to cents. Raw prices, per-record tags and classifications are unavailable in this edition. Readers can reproduce the aggregate calculations but cannot independently reconstruct those inputs.

## Reuse boundary

The public edition contains original analysis, diagrams and dated aggregates. It omits third-party pictures, listing copy, detailed datasets, reviewer links and acquisition logs. Earlier release files predate these changes. The software license does not grant redistribution rights to third-party content collected in other studies. Keep complete evidence private and check permissions before sharing new work.
