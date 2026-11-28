const themes=[
 ["续航与充电",/batter|akku|autonom|充電|バッテリ|charg|carica|bater[ií]a/i,"记录真实续航、充电周期和低电量行为"],
 ["连接与应用",/bluetooth|connect|pair|\bapp\b|アプリ|接続|conex|verbind|connexion|connett/i,"核验连接、账户、权限、订阅与文件导出流程"],
 ["拍摄与文件",/video|record|photo|camera|transfer|download|カメラ|撮影|録画|動画|写真/i,"测试真实录像参数、稳定性和导出成功率"],
 ["佩戴与结构",/comfort|\bfit\b|tight|heavy|frame|hinge|plastic|weight|頭|重い|装着|鼻|confort|monture|pesant|bügel|gestell/i,"按头围、鼻托、镜腿与连续佩戴建立测试矩阵"],
 ["翻译与语言",/translat|翻訳|traduc|übersetz/i,"固定语料和噪声场景验证语言对与时延"],
 ["显示与兼容",/display|screen|blur|focus|compatib|hdmi|usb|écran|pantalla|表示|ぼやけ/i,"分设备测试显示清晰度和兼容要求"],
 ["音频与通话",/sound|audio|volume|microphone|\bcall|speaker|音|通話|écout|mikrofon/i,"测试漏音、风噪与对方可懂度"],
 ["售后与耐久",/refund|support|broke|defect|return|fragile|garant|fault|壊|故障|返品|rück|rembours/i,"验证充放电、开合可靠性与售后响应"],
];
export function analyzeReviews(a){
 const products=new Map(a.rows.map(r=>[r.market+":"+r.asin,r]));
 const seen=new Map();let raw=0,excluded=0,missingBody=0;
 for(const p of a.reviews||[]) for(const r of p.reviews||[]) {
   raw++;
   const product=products.get(p.market+":"+p.asin);
   if(!product || ["配件","其他或待分类"].includes(product.cluster)){excluded++;continue;}
   if(!r.body){missingBody++;continue;}
   const key=r.id || `${p.market}:${p.asin}:${r.index}`;
   if(seen.has(key)){const v=seen.get(key);if(!v.sourceMarkets.includes(p.market))v.sourceMarkets.push(p.market);continue;}
   const matched=themes.filter(([,rx])=>rx.test(r.body)).map(([theme])=>theme);
   seen.set(key,{id:r.id,market:p.market,sourceMarkets:[p.market],asin:p.asin,cluster:product.cluster,rating:r.rating,dateRaw:r.dateRaw,verifiedPurchase:r.verifiedPurchase,variationRaw:r.variationRaw,url:r.url||product.url,artifactId:p.artifactId,scope:p.scope||"review_page",themes:matched,lowStar:Number.isFinite(r.rating)&&r.rating<=3});
 }
 const records=[...seen.values()], low=records.filter(r=>r.lowStar);
 const summary=themes.map(([theme,,action])=>({theme,count:low.filter(r=>r.themes.includes(theme)).length,denominator:low.length,productCount:new Set(low.filter(r=>r.themes.includes(theme)).map(r=>r.asin)).size,action,interpretation:"≤3星且正文提及此主题；提及不等于负面归因，需逐条复核"})).sort((a,b)=>b.count-a.count);
 const annotations=(a.reviewAnnotations||[]).filter(c=>seen.has(c.reviewId)).map(c=>({...c,...seen.get(c.reviewId),reviewId:c.reviewId}));
 return {raw,excluded,missingBody,unique:records.length,lowStar:low.length,records,summary,annotations,scope:"详情展示样本，按reviewId跨站去重；来源站点不代表评论者国家，评论日期与抓取日期分开"};
}
