export const TYPES={camera:"拍摄或AI拍摄眼镜",brand:"Meta/Ray-Ban/Oakley 品牌词眼镜",assistant:"AI助手或翻译眼镜",audio:"音频眼镜",display:"AR显示眼镜"};
const quantile=(values,q=.5)=>{const a=values.filter(Number.isFinite).sort((a,b)=>a-b);if(!a.length)return null;const p=(a.length-1)*q,l=Math.floor(p),h=Math.ceil(p);return a[l]+(a[h]-a[l])*(p-l);};
const monthly=r=>Number.isFinite(r.purchaseLowerBound);
export function summarizeSegment(rows){
 const price=rows.filter(r=>Number.isFinite(r.price)), known=rows.filter(r=>Number.isFinite(r.reviewCount)),low=known.filter(r=>r.reviewCount<50),signal=rows.filter(monthly);
 return {n:rows.length,priced:price.length,q1:quantile(price.map(r=>r.price),.25),median:quantile(price.map(r=>r.price)),q3:quantile(price.map(r=>r.price),.75),reviewMedian:quantile(known.map(r=>r.reviewCount)),reviewKnown:known.length,low:low.length,lowSignal:low.filter(monthly).length,signal:signal.length,signalRate:rows.length?signal.length/rows.length:null,lowerBound:signal.reduce((n,r)=>n+r.purchaseLowerBound,0),ratingMedian:quantile(rows.map(r=>r.rating))};
}
export function buildMarketBrief(a){
 // Unpriced rows still carry valid unitless review/purchase evidence. A foreign
 // currency price remains excluded, while absent price/currency is not a zero.
 const valid=a.rows.filter(r=>r.contextEligible && (r.currency===a.marketSummaries.find(m=>m.market===r.market)?.currency || (r.currency==null && r.price==null)));
 const markets=a.marketSummaries.map(m=>({market:m.market,name:m.name,currency:m.currency,segments:Object.fromEntries(Object.entries(TYPES).map(([key,c])=>[key,summarizeSegment(valid.filter(r=>r.market===m.market&&r.cluster===c))]))}));
 const us=markets.find(m=>m.market==="US"),usRows=valid.filter(r=>r.market==="US"&&r.cluster===TYPES.camera&&Number.isFinite(r.price));
 const priceBands=[[0,50,"<$50"],[50,75,"$50–74.99"],[75,100,"$75–99.99"],[100,150,"$100–149.99"],[150,Infinity,"≥$150"]].map(([lo,hi,label])=>({label,lo,hi:hi===Infinity?null:hi,...summarizeSegment(usRows.filter(r=>r.price>=lo&&r.price<hi))}));
 const keywordProfiles=[];
 for(const keyword of [...new Set(a.rawRows.filter(r=>r.market==="US").map(r=>r.keyword).filter(Boolean))]){
  const map=new Map();for(const r of a.rawRows.filter(r=>r.market==="US"&&r.keyword===keyword)){if(!map.has(r.asin)||r.capturedAt>=map.get(r.asin).capturedAt)map.set(r.asin,r);}
  const rs=[...map.values()];const counts=Object.fromEntries(Object.entries(TYPES).map(([key,c])=>[key,rs.filter(r=>r.cluster===c).length]));
  const k=a.seller.keywordRows.find(k=>k.market==="US"&&k.keyword===keyword);
  keywordProfiles.push({keyword,n:rs.length,counts,exclusive:k?.exclusive||0,overlap:k?.overlap||0});
 }
 const selected=[
  ["US","B0FLYDJHB4","品牌价位参照","Ray-Ban Meta","品牌、镜框与生态构成高价位竞争，不适合把无品牌首发款直接定在同一档。"],
  ["US","B0HMWMSGWR","中价位成交参照","基础拍摄款","53美元附近已有较强购买提示；基础录像和音频组合本身已有买家需求。"],
  ["US","B0HHHG6KQY","低评价积累案例","轻量拍摄款","评价积累较少仍出现购买提示，适合用来拆解图片、场景和产品表达。"],
  ["UK","B0HL3H4LYF","英国SKU参照","32GB / 变色镜片款","把存储、镜片和使用场景组合成一个明确版本，便于解释产品差异。"],
  ["JP","B0H6Z9XPRH","日本价格参照","Imspace 拍摄眼镜","约一万日元的拍摄路线已有购买提示，标题集中强调主观视角、摄像与双麦克风。"],
  ["CA","B0HHM8QMR7","优惠后价格参照","可替换镜片拍摄款","页面标价与券后价相差显著；跨站定价需要把促销呈现一起拆解。"],
 ].map(([market,asin,role,label,meaning])=>{const row=a.rows.find(r=>r.market===market&&r.asin===asin);return row?{...row,role,label,meaning}:null;}).filter(Boolean);
 const coupons=a.rows.filter(r=>r.contextEligible&&r.coupon&&/you pay/i.test(r.coupon)).map(r=>{const m=r.coupon.match(/you pay\s*[^\d]*([\d,]+(?:\.\d{1,2})?)/i);return m?{market:r.market,asin:r.asin,title:r.title,price:r.price,currency:r.currency,couponPrice:Number(m[1].replace(/,/g,"")),raw:r.coupon,url:r.url}:null;}).filter(Boolean);
 const purity={excluded:a.rows.filter(r=>["配件","其他或待分类"].includes(r.cluster)).length,knownSmart:a.rows.filter(r=>Object.values(TYPES).includes(r.cluster)).length};
 const editorialReady=selected.length===6 && ["US","UK","JP","DE","CA","FR","IT","ES","AU"].every(code=>markets.some(m=>m.market===code));
 const mid=priceBands.slice(1,3).reduce((n,p)=>n+p.n,0);
 const conclusions=editorialReady ? [
  ["总体判断","建议以美国中价位拍摄眼镜为主攻方向，英国延展，日本做本地化。",`美国拍摄类价格中位 USD ${us.segments.camera.median}；${us.segments.camera.lowSignal} 条商品低于50评价且出现月购提示。`],
  ["竞争格局","以基础记录与分享用途切入，品牌生态和AR分别经营。",`美国品牌词眼镜价格中位 USD ${us.segments.brand.median}，拍摄类 USD ${us.segments.camera.median}，AR显示 USD ${us.segments.display.median}。`],
  ["价格策略","建议美国主推价 $69.99，入门 $59.99，升级 $89.99。",`$50–99.99覆盖美国拍摄类 ${mid}/${us.segments.camera.n} 件本币可比样本；建议价格属于产品规划。`],
  ["进入空间","低评价商品也出现购买提示，可围绕具体场景和产品体验建立差异。",`美国拍摄类 ${us.segments.camera.low} 条低评价样本，其中 ${us.segments.camera.lowSignal} 条有月购提示；评价数中位 ${us.segments.camera.reviewMedian}。`],
  ["产品机会","把稳定录制、手机导出与舒适佩戴作为首发体验。","已摘要评论涉及文件传输、宣传与应用不一致、下载与续航、充电、拾音和镜腿压力。"],
  ["内容与流量","拍摄词承接核心需求，泛AI词明确用途，AR另建页面。","关键词类型构成与独占ASIN见关键词对比；页面顺序：记录场景→原片→导出→长期使用。"],
  ["经营安排","先集中一个主推款的硬件、内容与售后，再做站点和版本延展。","净收入扣除销售费用与目标贡献利润后，倒推采购、头程和履约合计预算；成本输入保留在利润测算。"],
 ].map(([module,judgment,evidence])=>({module,judgment,evidence})) : null;
 const definition=editorialReady ? [
  ["目标定位","面向旅行、遛宠和日常记录的轻量拍摄眼镜；美国首发，英国延展，日本本地化。","用清楚的记录用途解释购买价值，先集中一个主推款。"],
  ["核心功能","实体录制按键、可见录制指示、真实参数、手机相册导出与统一应用入口。","文件传输与应用不一致是已摘要评论中的具体问题。"],
  ["版本梯度","建议美国 $59.99 / $69.99 / $89.99；通过镜片、存储和配件组合区分。","同一硬件平台控制复杂度，升级差异需要买家能直接理解。"],
  ["体验要求","分别说明录像/音乐/待机续航；前置镜框尺寸、鼻托、充电状态与拾音场景。","把使用预期说清楚，并在选型与售后流程中处理对应问题。"],
  ["内容要求","场景图→真实原片→配对导出→佩戴与续航→功能费用及售后入口。","将商品页、包装说明和应用操作组成一致的购买与使用体验。"],
  ["经营边界","AR显示单独经营；翻译和AI问答作为清楚说明支持范围的附加功能。","不同产品的需求、设备要求与价格层次不同。"],
 ].map(([module,definition,reason])=>({module,definition,reason})) : null;
 return {version:"editorial-4.0",editorialReady,markets,us,priceBands,keywordProfiles,selected,coupons,purity,conclusions,definition,strategicPrices:{US:[59.99,69.99,89.99],UK:[49.99,59.99,79.99],JP:[8980,9980,12980]},pricingBasis:"建议SKU价格，属于经营建议；页面实际价格另见样本数据。",focus:"美国中价位拍摄眼镜；英国同类延展，日本本地化版本；德国AR单独研究"};
}
