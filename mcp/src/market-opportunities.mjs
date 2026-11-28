export function opportunityMarkets(a) {
 const cluster=a.seller.opportunities[0]?.cluster;
 return a.marketSummaries.map(m=>{
  const rs=a.rows.filter(r=>r.market===m.market&&r.cluster===cluster&&r.contextEligible&&r.currency===m.currency);
  const low=rs.filter(r=>Number.isFinite(r.reviewCount)&&r.reviewCount<50);
  const signals=low.filter(r=>r.purchaseLowerBound!==null&&r.purchaseLowerBound!==undefined);
  const g=a.seller.competition.find(g=>g.market===m.market&&g.cluster===cluster);
  return {market:m.market,name:m.name,currency:m.currency,sample:rs.length,low:low.length,signal:signals.length,rate:low.length?signals.length/low.length:0,highReviewCount:rs.filter(r=>r.reviewCount>=1000).length,brandWordCount:a.rows.filter(r=>r.market===m.market&&r.premiumBrandMention).length,price:g,examples:signals.filter(r=>r.price!==null).sort((a,b)=>b.purchaseLowerBound-a.purchaseLowerBound).slice(0,2)};
 }).sort((x,y)=>y.signal-x.signal||y.rate-x.rate);
}
