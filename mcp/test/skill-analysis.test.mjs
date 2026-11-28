import test from "node:test";
import assert from "node:assert/strict";
import {deduplicateSnapshots, normalizeCard, selectDetailAsins, classifyProduct} from "../src/analysis.mjs";
import {buildSellerAnalysis} from "../src/seller-analysis.mjs";
import {parsePage} from "../src/parser.mjs";
import {analyzeReviews} from "../src/review-analysis.mjs";
import {opportunityMarkets} from "../src/market-opportunities.mjs";
import {buildMarketBrief, summarizeSegment} from "../src/market-brief.mjs";
const row={market:"CA",asin:"B012345678",currency:"CAD",postal:"M5V 2T6",title:"camera glasses",cluster:"拍摄或AI拍摄眼镜",features:["拍摄"],contextEligible:true,price:60,reviewCount:50,rating:4,purchaseRaw:"100 bought in past month",detailStatus:"not_requested",capturedAt:"2026-11-21T00:00:00Z"};
test("latest same-context snapshot replaces duplicate keyword exposures; currency stays separate",()=>{
 const raw=[row,{...row,postal:"M5V2T6",delivery:"different header",keyword:"camera",price:65,capturedAt:"2026-11-22T00:00:00Z"},{...row,currency:"USD",price:40}];
 const out=deduplicateSnapshots(raw);assert.equal(out.length,2);assert.equal(out[0].price,65);assert.equal(raw.length,3);
});
test("keyword overlap does not inflate product demand or use missing prices as zero",()=>{
 const a={taxonomy:"ai_glasses",rows:[row,{...row,asin:"B022345678",price:null,purchaseRaw:null}],rawRows:[{...row,keyword:"camera"},{...row,keyword:"camera"},{...row,keyword:"smart"}],marketSummaries:[{market:"CA",currency:"CAD",uniqueCount:2,detailsSucceeded:0}],details:[],reviews:[],ranks:[]};
 const s=buildSellerAnalysis(a);assert.equal(s.keywordRows[0].exposures,2);assert.equal(s.keywordRows[0].unique,1);assert.equal(s.keywordRows[0].overlap,1);assert.equal(s.competition[0].prices,1);assert.equal(s.competition[0].purchaseLabels,1);assert.equal(s.score,null);assert.ok(s.scoring.every(x=>x.score===null));assert.equal(s.scoring.reduce((n,x)=>n+x.weight,0),100);assert.equal(s.gates.length,5);assert.equal(s.definition.length,6);
});
test("detail title is preferred and its provenance survives normalization",()=>{
 const r=normalizeCard({title:"short",asin:row.asin},{market:"CA",source:{},artifactId:"search",researchKeyword:"camera",researchPage:2},{status:"ok",artifactId:"detail",data:{product:{title:"AI camera glasses",bullets:[]}}});
 assert.equal(r.title,"AI camera glasses");assert.equal(r.searchTitle,"short");assert.equal(r.titleBasis,"detail_title");assert.equal(r.keyword,"camera");assert.equal(r.pageNumber,2);
});
test("detail sampling covers functional groups and review tiers rather than first results only",()=>{
 const cards=[...Array.from({length:5},(_,i)=>({asin:`C${i}`,title:"camera glasses",ratingCountRaw:String(1000-i*200)})),{asin:"A0",title:"XREAL AR glasses",ratingCountRaw:"100"}];
 const sample=selectDetailAsins(cards,4);assert.ok(sample.includes("A0"));assert.ok(sample.includes("C0"));assert.ok(sample.includes("C2"));assert.equal(new Set(sample).size,4);
 assert.equal(classifyProduct("Rokid AI translation glasses").cluster,"AI助手或翻译眼镜");
});
test("modern review hooks exclude interface copy and preserve the observed review link",()=>{
 const html='<div data-hook="review" id="R-FIXTURE"><a href="/portal/customer-reviews/srp/-/R-FIXTURE"><h5 data-hook="reviewTitle">Fixture title</h5></a><div data-hook="reviewText"><div class="a-hidden">Full content visible</div><div data-hook="reviewRichContentContainer"><p>Fixture body only.</p></div><button>Read more</button></div></div>';
 const r=parsePage(html,{url:"https://www.amazon.ca/dp/B012345678",market:"CA"}).reviews[0];
 assert.equal(r.body,"Fixture body only.");assert.equal(r.title,"Fixture title");assert.equal(r.url,"https://www.amazon.ca/portal/customer-reviews/srp/-/R-FIXTURE");
});
test("reviews deduplicate cross-market IDs and exclude unrelated products and absent bodies",()=>{
 const product={...row,reviewCount:1};
 const s=analyzeReviews({rows:[product,{...product,market:"UK"},{...product,asin:"WATCH",cluster:"其他或待分类"}],reviews:[{market:"CA",asin:product.asin,reviews:[{id:"R1",body:"Good sound but short battery",rating:3}]},{market:"UK",asin:product.asin,reviews:[{id:"R1",body:"Good sound but short battery",rating:3},{id:"R2",body:null,rating:1}]},{market:"CA",asin:"WATCH",reviews:[{id:"R3",body:"Fixture watch review",rating:1}]}]});
 assert.equal(s.unique,1);assert.equal(s.lowStar,1);assert.equal(s.excluded,1);assert.equal(s.missingBody,1);assert.deepEqual(s.records[0].sourceMarkets,["CA","UK"]);
 assert.equal(classifyProduct("AI Smart Watch with Voice Assistant",["Bluetooth"]).cluster,"其他或待分类");
});
test("market opportunity signal requires low known reviews, parsed monthly signal and local currency",()=>{
 const base={...row,reviewCount:10,purchaseLowerBound:50};
 const rs=[base,{...base,asin:"2",reviewCount:null},{...base,asin:"3",purchaseLowerBound:null},{...base,asin:"4",currency:"USD"},{...base,asin:"5",contextEligible:false}];
 const [m]=opportunityMarkets({rows:rs,marketSummaries:[{market:"CA",currency:"CAD"}],seller:{opportunities:[{cluster:row.cluster}],competition:[]}});
 assert.equal(m.sample,3);assert.equal(m.low,2);assert.equal(m.signal,1);assert.equal(m.rate,.5);
});
test("glasses cleaning cloth and photochromic audio claims do not become camera devices",()=>{
 assert.equal(classifyProduct("[DABLOCKS] メガネ拭き メガネクリーナー マイクロファイバー カメラレンズ").cluster,"配件");
 assert.equal(classifyProduct("OhO Photochromic Bluetooth Sunglasses").cluster,"音频眼镜");
 assert.equal(classifyProduct("Rokid Glasses mit Display, ChatGPT KI-Assistent").cluster,"AR显示眼镜");
 assert.equal(classifyProduct("Smart Bluetooth glasses without camera").cluster,"音频眼镜");
});
test("editorial statistics exclude missing reviews and foreign context; price bands reconcile",()=>{
 const base={...row,market:"US",currency:"USD",reviewCount:10,purchaseLowerBound:50,price:69.99};
 const rs=[base,{...base,asin:"2",price:50,reviewCount:null,purchaseLowerBound:null},{...base,asin:"3",price:150},{...base,asin:"4",contextEligible:false},{...base,asin:"5",currency:"CAD"}];
 const a={rows:rs,rawRows:rs,marketSummaries:[{market:"US",currency:"USD"}],seller:{keywordRows:[]}};
 const b=buildMarketBrief(a);assert.equal(b.us.segments.camera.n,3);assert.equal(b.us.segments.camera.low,2);assert.equal(b.us.segments.camera.lowSignal,2);assert.equal(b.priceBands.reduce((n,p)=>n+p.n,0),3);assert.equal(b.priceBands[1].n,2);assert.equal(b.priceBands[4].n,1);assert.equal(b.editorialReady,false);
 const empty=summarizeSegment([]);assert.equal(empty.median,null);assert.equal(empty.signalRate,null);
 const missingPrice={...base,asin:"6",price:null,currency:null,reviewCount:2000,purchaseLowerBound:null};
 const withMissing=buildMarketBrief({...a,rows:[...rs,missingPrice]});assert.equal(withMissing.us.segments.camera.n,4);assert.equal(withMissing.us.segments.camera.priced,3);assert.equal(withMissing.us.segments.camera.reviewMedian,10);assert.equal(withMissing.priceBands.reduce((n,p)=>n+p.n,0),3);
});
