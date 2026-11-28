// Seller-facing interpretation follows the two pre-existing local skills.
// Observations, analyst hypotheses and missing decision inputs remain separate.
import {opportunityMarkets} from "./market-opportunities.mjs";
import { analyzeReviews } from "./review-analysis.mjs";
export const skillProfile = {
  content: "amazon-market-research / Amazon产品调研",
  logic: "amazon-category-market-analysis / Amazon热销品分析",
  schema: "references/report_schema.md",
  evidence: "Amazon MCP 页面快照、ASIN、采集时间与 artifactId",
  modules: ["结论总览", "机会点排序", "目标产品定义", "价格结构", "关键词对比", "竞争与评论壁垒", "功能与评论证据", "机会评分", "风险矩阵", "利润测算", "GoNoGo决策"],
};
const med = (xs) => quantile(xs, 0.5);
function quantile(xs, q) {
  const s = xs.filter(Number.isFinite).sort((a,b)=>a-b);
  if (!s.length) return null;
  const p=(s.length-1)*q, lo=Math.floor(p), hi=Math.ceil(p);
  return s[lo]+(s[hi]-s[lo])*(p-lo);
}
const uniq = (rs) => { const m=new Map();for(const r of rs){const k=r.asin||r.artifactId+":"+r.indexInPage;if(!m.has(k)||String(r.capturedAt||"")>=String(m.get(k).capturedAt||""))m.set(k,r);}return [...m.values()]; };
const main = (r) => !["配件", "其他或待分类"].includes(r.cluster);
const priceText = (g) => g.prices ? `${g.market} ${g.currency} ${g.q1.toFixed(2)}–${g.q3.toFixed(2)}（n=${g.prices}）` : `${g.market} 无可比价格`;
const ref = (r) => ({market:r.market, asin:r.asin, title:r.title, url:r.url, artifactId:r.artifactId, detailArtifactId:r.detailArtifactId, capturedAt:r.capturedAt, price:r.price, currency:r.currency, purchaseRaw:r.purchaseRaw});
export function buildSellerAnalysis(a) {
  const reviewInsights=analyzeReviews(a);
  const core=a.rows.filter(main), eligible=core.filter(r=>r.contextEligible);
  const keywordRows=[], competition=[], priceBands=[], features=[], brands=[], maturity=[], rankComparison=[];
  for (const m of a.marketSummaries) {
    const rs=core.filter(r=>r.market===m.market), raw=a.rawRows.filter(r=>r.market===m.market);
    const keys=[...new Set(raw.map(r=>r.keyword).filter(Boolean))];
    for (const keyword of keys) {
      const occurrences=raw.filter(r=>r.keyword===keyword), u=uniq(occurrences), related=u.filter(main);
      const compare=related.filter(r=>r.contextEligible && r.currency===m.currency && Number.isFinite(r.price));
      const others=new Set(raw.filter(r=>r.keyword!==keyword).map(r=>r.asin));
      keywordRows.push({market:m.market,keyword,exposures:occurrences.length,unique:u.length,relevant:related.length,overlap:u.filter(r=>others.has(r.asin)).length,exclusive:u.filter(r=>!others.has(r.asin)).length,sponsored:occurrences.filter(r=>r.sponsored).length,priced:compare.length,medianPrice:med(compare.map(r=>r.price)),currency:m.currency,purchaseLabels:related.filter(r=>r.purchaseRaw).length,leadingType:most(related.map(r=>r.cluster)),artifacts:[...new Set(occurrences.map(r=>r.artifactId))]});
    }
    for (const cluster of [...new Set(rs.map(r=>r.cluster))]) {
      const group=rs.filter(r=>r.cluster===cluster), priced=group.filter(r=>r.contextEligible && r.currency===m.currency && Number.isFinite(r.price)), known=group.filter(r=>Number.isFinite(r.reviewCount));
      competition.push({market:m.market,cluster,sample:group.length,prices:priced.length,currency:m.currency,q1:quantile(priced.map(r=>r.price),.25),median:med(priced.map(r=>r.price)),q3:quantile(priced.map(r=>r.price),.75),reviewKnown:known.length,reviewMedian:med(known.map(r=>r.reviewCount)),under50:known.filter(r=>r.reviewCount<50).length,over1000:known.filter(r=>r.reviewCount>=1000).length,ratingMedian:med(group.map(r=>r.rating)),purchaseLabels:group.filter(r=>r.purchaseRaw).length,detailCount:group.filter(r=>r.detailStatus==="ok").length,examples:group.filter(r=>r.detailStatus==="ok").slice(0,3).map(ref)});
    }
    const edges=m.currency==="JPY"?[0,5000,10000,20000,40000,80000,Infinity]:[0,30,60,100,200,400,Infinity];
    const priced=rs.filter(r=>r.contextEligible && r.currency===m.currency && Number.isFinite(r.price));
    for (let i=0;i<edges.length-1;i++) {
      const g=priced.filter(r=>r.price>=edges[i] && r.price<edges[i+1]);
      priceBands.push({market:m.market,currency:m.currency,band:`${edges[i]}–${edges[i+1]===Infinity?"以上":`<${edges[i+1]}`}`,count:g.length,denominator:priced.length,purchaseLabels:g.filter(r=>r.purchaseRaw).length,medianReviews:med(g.map(r=>r.reviewCount)),leadingType:most(g.map(r=>r.cluster))});
    }
    const ds=rs.filter(r=>r.detailStatus==="ok");
    for (const feature of [...new Set(rs.flatMap(r=>r.features))]) features.push({market:m.market,feature,claims:rs.filter(r=>r.features.includes(feature)).length,sample:rs.length,detailClaims:ds.filter(r=>r.features.includes(feature)).length,detailSample:ds.length,status:"商家声明；未进行性能实测"});
    for (const brand of [...new Set(ds.map(r=>r.brand).filter(Boolean))]) brands.push({market:m.market,brand,detailSample:ds.filter(r=>r.brand===brand).length,denominator:ds.filter(r=>r.brand).length,basis:"仅详情已观察到品牌原文的子样本；不是市场份额"});
    for (const [tier,accept] of [["低评价样本 (<50)",r=>r.reviewCount<50],["中评价样本 (50–999)",r=>r.reviewCount>=50&&r.reviewCount<1000],["高评价样本 (≥1000)",r=>r.reviewCount>=1000]]) {
      const g=rs.filter(r=>Number.isFinite(r.reviewCount)&&accept(r));
      maturity.push({market:m.market,tier,count:g.length,medianPrice:med(g.filter(r=>r.contextEligible&&r.currency===m.currency).map(r=>r.price)),currency:m.currency,purchaseLabels:g.filter(r=>r.purchaseRaw).length,topFeatures:counts(g.flatMap(r=>r.features)).slice(0,3).map(x=>`${x[0]} ${x[1]}`).join("；"),interpretation:"评论数量只表示可见评价积累，不等于上架时间或新品身份"});
    }
    const rankPages=(a.ranks||[]).filter(r=>r.market===m.market);
    for (const p of rankPages) {
      const ids=new Set(rs.map(r=>r.asin)), rankAsins=[...new Set(p.products.map(r=>r.asin).filter(Boolean))];
      rankComparison.push({market:m.market,operation:p.operation,status:p.status,count:rankAsins.length,overlap:rankAsins.filter(id=>ids.has(id)).length,url:p.source?.url,artifactId:p.artifactId,scope:"由已观察到类目链接取得；类目范围待人工确认，不当作AI眼镜全类目排名"});
    }
  }
  const routes = a.taxonomy === "ai_glasses" ? [
    {cluster:"拍摄或AI拍摄眼镜",name:"单场景轻量拍摄",audience:"骑行、旅行与第一视角记录",hypothesis:"先验证稳定录制、导出和佩戴体验，再决定是否加入翻译",difficulty:"中高；需样机验证光学、温升、应用连接",risk:"高：拍摄隐私、退货、应用依赖",test:"同场景连续录制、抖动、热量、导出成功率和实际续航"},
    {cluster:"AI助手或翻译眼镜",name:"有边界的翻译助手",audience:"旅行交流与固定语言对",hypothesis:"以可复现语言对与噪声场景验证准确度和时延",difficulty:"高；服务成本、语种和账户依赖待核",risk:"高：翻译承诺、订阅和连接可用性",test:"固定语料与双向对话；标注联网、账户、收费及离线边界"},
    {cluster:"音频眼镜",name:"通勤音频与佩戴",audience:"日常通勤、轻运动、免手持通话",hypothesis:"验证漏音、通话拾音和长时间佩戴是否形成可感知差异",difficulty:"中；声学、结构与适配",risk:"中高：同质化、退货和价差竞争",test:"安静/街道/风噪通话与不同头围试戴"},
    {cluster:"AR显示眼镜",name:"便携大屏显示",audience:"移动观影与便携办公",hypothesis:"按显示类目单独立项，确认兼容设备与视觉舒适边界",difficulty:"高；光学与设备兼容支持",risk:"高：供应链、视觉体验与售后",test:"逐设备兼容矩阵、清晰区域、适配与连续佩戴"},
  ] : [...new Set(core.map(r=>r.cluster))].map(cluster=>({cluster,name:cluster,audience:"目标用户待访谈确认",hypothesis:"依据样本定义可验证差异",difficulty:"待供应链评估",risk:"待核验",test:"核心性能与真实使用场景测试"}));
  const opportunities=routes.map(route=>{
    const rs=eligible.filter(r=>r.cluster===route.cluster && !r.premiumBrandMention), gs=competition.filter(g=>g.cluster===route.cluster&&g.prices>=3);
    const details=rs.filter(r=>r.detailStatus==="ok"), signals=rs.filter(r=>r.purchaseRaw);
    const coded=reviewInsights.annotations.filter(r=>r.cluster===route.cluster);
    return {...route,sample:rs.length,detailCount:details.length,purchaseLabels:signals.length,priority:rs.length>=20&&details.length>=5&&signals.length>=5?"先做样机验证":"条件验证",evidence:`${rs.length} 条地区核验通过且标题未出现 Meta/Ray-Ban/Oakley 的样本；${signals.length} 条购买提示；${details.length} 条详情。`,gap:coded.length?"已复核个案："+coded.map(c=>c.summary).join("；")+"。不能外推全部竞品，解决方案仍需样机验证。":"尚无该方向已复核痛点个案；以下为待验证产品假设",price:gs.map(priceText).join("；")||"可比价格不足，暂不建议定价",priceBasis:"区间为同类型全样本价格四分位区间，品牌词眼镜另列；不等于建议上市价",examples:details.slice(0,3).map(ref)};
  }).map(o=>({...o,reviewCases:reviewInsights.annotations.filter(r=>r.cluster===o.cluster).length})).map(o=>({...o,priority:o.priority==="先做样机验证"&&o.reviewCases?"先做样机验证":"条件验证"})).sort((x,y)=>(x.priority==="先做样机验证"?-1:1)-(y.priority==="先做样机验证"?-1:1)||y.detailCount-x.detailCount||y.purchaseLabels-x.purchaseLabels).map((x,i)=>({...x,order:i+1,level:"研究验证优先级；商业机会等级未定"}));
  const primary=opportunities.find(o=>o.sample>0);
  const definition=[
    ["目标定位",primary?`${primary.name}：${primary.audience}`:"暂不锁定目标产品",primary?`当前证据覆盖支持优先验证；${primary.evidence}`:"样本不足"],
    ["核心功能",primary?.hypothesis||"先补齐竞品证据", "产品开发假设，不是已证明的用户痛点"],
    ["可选升级","仅在核心功能达标后验证翻译、配镜、存储或续航升级","将附加功能与付费意愿单独验证；避免堆叠未验证声明"],
    ["硬件要求",primary?.test||"按目标场景建立测试清单","供应商需提供可重复测试数据，数值规格待样机基线确定"],
    ["内容要求","展示真实操作、连接步骤、兼容设备、收费条件和限制","围绕买家决策障碍组织主图、视频、说明书和客服内容"],
    ["不建议","未验证即宣传全场景AI/翻译能力，或以品牌词样本证明自主品牌竞争力","品牌授权、功能性能与实际利润尚未形成闭环证据"],
  ].map(([module,definition,reason])=>({module,definition,reason}));
  const reviewCount=reviewInsights.unique;
  const rankingReady=rankComparison.some(r=>r.status==="ok"&&r.count>0);
  const scoring=[
    ["市场容量",20,`${eligible.filter(r=>r.purchaseRaw).length} 条可见购买提示；无市场总体分母`,"连续快照、更多关键词与外部容量依据"],
    ["竞争强度",20,`${keywordRows.length} 个站点/关键词样本组合；已分层评价与价格`,"同节点榜单、品牌与自然位复核"],
    ["利润空间",20,"采购、履约、投放、优惠和退货成本未提供","逐站逐SKU填写利润模型"],
    ["差异化空间",15,`${features.length} 条站点/功能声明统计；性能未实测`,"样机测试与竞品对比"],
    ["用户痛点清晰度",10,`${reviewCount} 条去重评论；${reviewInsights.lowStar} 条≤3星；${reviewInsights.annotations.length} 个已复核个案`,reviewCount?"扩大逐条编码并与实测交叉验证；详情评论不代表全体买家":"评论页受限时保留缺口；不得从卖点推定用户抱怨"],
    ["供应链可实现性",10,"未提供报价、良率和可靠性证据","供应商、MOQ、交付周期与样机验证"],
    ["合规/IP风险",5,"未进行目标站点法律与授权核验","按型号、国家与功能获取适用要求和专业审核"],
  ].map(([factor,weight,evidence,next])=>({factor,weight,score:null,evidence,next}));
  const risks=[
    ["样本与需求", "高", "搜索结果受关键词、时间与配送地影响", "扩大词池和连续快照；按同类目对照榜单", "调研负责人"],
    ["评论与质量", "高", `${reviewCount} 条去重展示评论；${reviewInsights.annotations.length} 个复核个案；存在展示选择偏差`, "补评论编码、退货原因与样机故障记录", "产品/质量"],
    ["利润与退货", "高", "缺成本、PPC、优惠和退货损耗输入", "以压力场景贡献利润为首单门槛", "运营/财务"],
    ["应用与功能", "高", "标题与五点卖点为商家声明", "账号、订阅、语种、连接和兼容性测试", "研发/供应链"],
    ["目标国要求与IP", "待专业核验", "未验证无线、电池、隐私及品牌授权适用性", "按目标市场和型号完成审核后再上市", "合规/法务"],
  ].map(([risk,level,evidence,mitigation,owner])=>({risk,level,evidence,mitigation,owner,status:"未关闭"}));
  const gates=[
    ["是否进入","可以进入分方向样机验证；暂不作商业进入或批量备货决定","成本、评论痛点、实测和适用要求尚未闭环"],
    ["首单建议","当前不设首单数量","先提供现金预算、MOQ、供应周期与可接受亏损上限"],
    ["放量条件","压力场景贡献利润达标，核心功能通过，质量和退货指标稳定","指标阈值由卖家按经营目标填写；不得以本报告评分替代"],
    ["停止条件","关键功能无法复现、压力场景亏损或关键准入证据无法完成","停止对应方向的商业投入，保留证据与复盘记录"],
    ["立项门槛","目标站点/用户/核心场景明确，至少完成成本模型、竞品测试与风险关闭","每个站点独立验收；不将一个站点结论外推全部站点"],
  ].map(([gate,decision,basis])=>({gate,decision,basis}));
  const conclusions=[
    ["总体判断",primary?`优先验证“${primary.name}”，商业进入结论仍待补证。`:"当前证据不足以锁定产品方向。",`${core.length} 条主产品样本；${a.details.filter(d=>d.status==="ok").length} 条成功详情。`],
    ["需求强度", "样本存在购买信号，无法据此估计市场容量。",`${eligible.filter(r=>r.purchaseRaw).length} 条地区核验通过的主产品记录有购买提示；跨站不累加成市场销量。`],
    ["竞争格局", "各功能类型与品牌词样本应分别研究。",`${keywordRows.length} 个站点/关键词组合；${core.filter(r=>r.premiumBrandMention).length} 条标题出现 Meta/Ray-Ban/Oakley。`],
    ["价格结构", "从同站同类型的四分位区间选择测试价，再用成本验证。",`${competition.filter(g=>g.prices>=3).length} 个站点/类型单元有至少3条本地价格；不同币种不直接比较。`],
    ["评论壁垒", "以评价积累区分竞品成熟度，不把低评论直接认作新品。",`${core.filter(r=>Number.isFinite(r.reviewCount)&&r.reviewCount>=1000).length} 条评价数≥1000；${core.filter(r=>Number.isFinite(r.reviewCount)&&r.reviewCount<50).length} 条<50；未知值单列。`],
    ["产品机会",primary?.hypothesis||"先补采样本",primary?.evidence||"证据不足"],
    ["主要风险", "评论、成本、功能与目标国要求尚未完成验证。",`评论正文 ${reviewCount} 条；榜单${rankingReady?"有页面样本但节点相关性待确认":"证据不足"}；机会评分保留待填。`],
  ].map(([module,judgment,evidence])=>({module,judgment,evidence}));
  // Each of the second skill's six layers must carry its own concrete evidence.
  const framework=a.marketSummaries.flatMap(m=>{
    const ks=keywordRows.filter(k=>k.market===m.market), cs=competition.filter(c=>c.market===m.market), ms=maturity.filter(x=>x.market===m.market), fs=features.filter(x=>x.market===m.market), ranks=rankComparison.filter(r=>r.market===m.market), s=cs.reduce((n,g)=>n+g.purchaseLabels,0);
    return [
      ["需求",s?"已观察到购买信号；容量仍未确定":"购买信号证据不足",`${s} 条主产品购买提示；${m.uniqueCount} 条全部类型样本`,"提示覆盖受样本与站点展示影响", "保留同ASIN连续快照，验证信号持续性"],
      ["搜索流量",`${ks.length} 个词池呈现不同购买意图`,ks.map(k=>`${k.keyword}：相关${k.relevant}/${k.unique}，独占${k.exclusive}`).join("；"),"词池独占ASIN表示新增样本，不表示搜索量", "优先测试相关性高的场景词；分别跟踪广告与自然位"],
      ["竞争结构","以功能、评价积累和品牌证据分层",cs.map(c=>`${c.cluster} ${c.sample}条/评价中位${c.reviewMedian??"未知"}`).join("；"),`榜单页面${ranks.length}个；未确认同节点前不作搜索/榜单份额对比`, "复核成熟竞品与低评价样本的差异，补齐同节点榜单"],
      ["产品路径","功能覆盖可用于制定测试清单",fs.map(f=>`${f.feature} ${f.claims}/${f.sample}`).join("；"),"功能出现不证明性能或买家满意度", "对照评论正文和样机实测后决定升级项"],
      ["SKU结构","先选核心场景，再做价格和升级梯度",cs.filter(c=>c.prices>=3).map(priceText).join("；")||"同类型本地价格不足", "区间只代表当前样本分布，定价须扣除全部变动成本", "入门款只保留核心功能；升级款需验证价差与贡献利润"],
      ["运营执行","先补决策输入，再设进入条件",`${m.detailsSucceeded}条详情；${ms.map(x=>x.tier+" "+x.count).join("；")}`,"抓取成功和商业可行性是两个独立状态", "完成词池验证、内容测试、利润压力测试及风险关闭"],
    ].map(([layer,judgment,evidence,meaning,action])=>({market:m.market,layer,judgment,evidence,meaning,action,type:"sample_based_judgment"}));
  });
  const reviewStatus=a.marketSummaries.flatMap(m=>["product_inline_reviews","review_page"].map(scope=>{const pages=(a.reviews||[]).filter(r=>r.market===m.market&&(r.scope||"review_page")===scope);return {market:m.market,status:pages.length?[...new Set(pages.map(r=>r.status))].join(","):"not_observed",scope,count:pages.reduce((n,r)=>n+r.reviews.filter(v=>v.body).length,0),artifactId:pages[0]?.artifactId||null};}));
  const result = {profile:skillProfile,executive:conclusions[0].judgment,conclusions,opportunities,definition,scoring,score:null,risks,gates,keywordRows,competition,priceBands,features,brands,maturity,rankComparison,framework,reviewCount,reviewInsights,reviewStatus,decision:"研究验证可推进；商业进入待补证"};
  result.marketCandidates=opportunityMarkets({...a,seller:result});
  return result;
}
function counts(values) {const map=new Map();for(const v of values) map.set(v,(map.get(v)||0)+1);return [...map].sort((a,b)=>b[1]-a[1]);}
function most(values) {return counts(values)[0]?.[0]||"无样本";}
