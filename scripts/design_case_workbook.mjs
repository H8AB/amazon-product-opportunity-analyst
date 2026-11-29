// Case workbook authoring with the host-provided @oai/artifact-tool runtime.
// Arguments: analysis.json, table-values.json, image-manifest.json, output.xlsx
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve(process.env.ARTIFACT_WORKSPACE||'.','package.json'));
const {Workbook,SpreadsheetFile}=await import(require.resolve('@oai/artifact-tool'));
const sharp=(await import(require.resolve('sharp'))).default;
const [analysisPath,tablesPath,imagesPath,out]=process.argv.slice(2);
const a=JSON.parse(await fs.readFile(analysisPath,'utf8'));
const tables=JSON.parse(await fs.readFile(tablesPath,'utf8'));
const manifest=JSON.parse(await fs.readFile(imagesPath,'utf8'));
const wb=Workbook.create();
const C={ink:'#233C48',deep:'#173F50',teal:'#087F86',pale:'#EDF5F4',white:'#FFFFFF',muted:'#637B85',gold:'#FFF1D7'};
const outputDir=path.dirname(out),qa=path.join(outputDir,'workbook-qa');await fs.mkdir(qa,{recursive:true});
const sheets={},specs={};
const order=['Decision dashboard','Conclusions','Opportunities','Product definition','SKU and entry plan','Opportunity score','Go No-Go','Risks','Overview','Market signals','Competition','Price bands','Search terms','Feature claims','Review themes','Demand and barriers','Product samples','Detail fields','Bullet evidence','Review evidence','Rank sources','Acquisition log','Method'];
for(const n of order)sheets[n]=wb.worksheets.add(n);
const col=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
const safe=v=>typeof v==='string'&&/^[=+@-]/.test(v)?"'"+v:v??null;
const plain=v=>Array.isArray(v)?v.map(plain).join(' | '):v&&typeof v==='object'?JSON.stringify(v):v??null;
const narrative=new Set(['Conclusions','Product definition','Risks','Go No-Go','Method','Opportunities','SKU and entry plan','Opportunity score']);
const subtitle={
 'Conclusions':'Seven decision modules · observed evidence and analyst judgment',
 'Opportunities':'Prioritized product opportunities · planning prices are recommendations',
 'Product definition':'Core product, buyer job, feature requirements and upgrade direction',
 'Overview':'Nine-site capture coverage · prices remain in local currency',
 'Market signals':'Camera-glasses entry signals · comparable local context only',
 'Competition':'Product clusters, local price quartiles and cumulative review barriers',
 'Price bands':'Within-site distribution · excludes accessories and unclassified products',
 'Search terms':'Observed search pools and overlap · not search volume',
 'Feature claims':'Claims in seller listings · not independently tested performance',
 'Review themes':'Topic mentions among 714 low-star reviews · not defect rates',
 'Review evidence':'3,268 unique review evidence records · source links retained',
 'Rank sources':'Observed ranking routes and coverage · not complete category sales',
 'Product samples':'All 1,761 product records · embedded main images · sources in right-hand columns',
 'Detail fields':'All 1,020 detail attempts · full bullets are expanded on Bullet evidence',
 'Bullet evidence':'One captured seller claim per row · complete evidence preserved',
 'Acquisition log':'All 1,258 capture events · status and original source identity',
 'Demand and barriers':'US camera-glasses purchase-signal examples · not an official bestseller list',
};
function width(header,name){
 if(['Site','Marketplace','Currency','Page','Position','Rank','Priority','Rating','Low star'].includes(header))return 12;
 if(/ASIN|Review ID/.test(header))return 20;
 if(header==='Image')return 19;
 if(/URL|Source page|artifact|Artifact/.test(header))return 42;
 if(/Judgment|Definition|Business reason|Evidence|Basis|Action|Gap|Seller claim|Bullets|Read this|Interpretation/.test(header))return narrative.has(name)?58:65;
 if(/Title|title/.test(header))return 57;
 if(/type|Type|Feature|Theme|Keyword|keyword|Module|Opportunity|Risk|Gate/.test(header))return 30;
 if(/Date|UTC|date|Captured/.test(header))return 25;
 if(/Price raw|Purchase label|Suggested price|Scope|Status|Decision|Status|Delivery/.test(header))return 32;
 return 20;
}
function table(name,headers,rows){
 const s=sheets[name],end=col(headers.length-1),last=rows.length+7;const widths=headers.map(h=>width(h,name));
 s.showGridLines=false;s.tabColor=narrative.has(name)?C.teal:C.muted;
 const all=s.getRange(`A1:${end}${Math.max(last,10)}`);all.format.font={name:'Arial',size:11,color:C.ink};all.format.verticalAlignment='center';
 s.mergeCells(`A2:${col(Math.min(headers.length-1,7))}2`);s.getRange('A2').values=[[name]];s.getRange('A2').format.font={name:'Arial',size:16,bold:true,color:C.deep};s.getRange('A2').format.rowHeight=30;
 s.mergeCells(`A3:${col(Math.min(headers.length-1,7))}4`);s.getRange('A3').values=[[subtitle[name]||'AI-glasses study · 21–22 November 2026 · English research workbook']];s.getRange('A3').format.font={name:'Arial',size:10,color:C.muted};s.getRange(`A3:${col(Math.min(headers.length-1,7))}4`).format.wrapText=true;
 s.getRange(`A7:${end}7`).values=[headers];s.getRange(`A7:${end}7`).format={fill:C.deep,font:{name:'Arial',size:11,bold:true,color:C.white},wrapText:true,rowHeight:44};
 if(rows.length)s.getRange(`A8:${end}${last}`).values=rows.map(r=>r.map(x=>safe(plain(x))));
 const data=s.getRange(`A8:${end}${Math.max(last,8)}`);data.format.wrapText=true;data.format.rowHeight=34;
 for(let j=0;j<headers.length;j++)s.getRange(`${col(j)}1:${col(j)}${last}`).format.columnWidth=widths[j];
 if(rows.length){const t=s.tables.add(`A7:${end}${last}`,true,'T'+name.replace(/[^A-Za-z]/g,''));t.style='TableStyleLight1';t.showBandedRows=true;t.showFilterButton=true;}
 rows.forEach((row,i)=>{let lines=Math.max(...row.map((x,j)=>String(plain(x)??'').split('\n').reduce((n,t)=>n+Math.max(1,Math.ceil(t.length/Math.max(10,widths[j]-2))),0)));const r=s.getRange(`A${i+8}:${end}${i+8}`);r.format.rowHeight=name==='Product samples'?90:Math.min(300,Math.max(34,lines*14+12));r.format.fill=i%2?C.white:C.pale;});
 s.freezePanes.freezeRows(7);if(headers.length>7)s.freezePanes.freezeColumns(2);
 headers.forEach((h,j)=>{
  const r=s.getRange(`${col(j)}8:${col(j)}${Math.max(last,8)}`);
  if(['Product URL','Review URL','Source URL','URL','Source page'].includes(h)){
   r.formulas=rows.map(row=>{const url=row[j];return [typeof url==='string'&&url.startsWith('https://')?'=HYPERLINK("'+url.replaceAll('"','""')+'","Open source")':null]});r.format.font.color='#096F87';
  }
  if(/price|^q1$|^q3$|^median$|^q1 local|^q3 local/.test(h.toLowerCase())&&!/raw|band|Suggested/i.test(h))r.setNumberFormat('#,##0.00;[Red](#,##0.00);0.00');
  if(/UTC/.test(h))r.setNumberFormat('yyyy-mm-dd hh:mm');
  if(/Share|rate/i.test(h))r.setNumberFormat('0.0%');
  if(/Reviews|Products|Sample|sample|count|Count|Exposures|Overlap|claims|Claims|ASIN count|mentions|denominator|lower bound|Distinct|Relevant|Local prices|Raw cards|Unique products|Detail success|Detail targets/i.test(h)&&!(/title|URL|Status|Date|UTC/.test(h)))r.setNumberFormat('#,##0');
 });
 specs[name]={headers,rows,widths,last,end};return s;
}
for(const t of tables){
 let [headers,...rows]=t.rows;
 if(t.name==='Product samples'){
  headers=[...headers,'Price band','Badges','Seller','Shipping','BSR text','Feature tags','Detail captured UTC','Detail source ID'];
  rows=rows.map((r,i)=>{const p=a.rows[i],v=p.price,edges=p.currency==='JPY'?[0,5000,10000,20000,40000,80000]:[0,30,60,100,200,400];let b=Number.isFinite(v)?edges.findLast(x=>v>=x):null;let upper=edges[edges.indexOf(b)+1];return [...r,b==null?'No observed price':`${p.currency} ${b}${upper?'–<'+upper:'+'}`,p.badges,p.seller,p.shipping,p.bsr,p.features,p.detailCapturedAt,p.detailArtifactId]});
 }
 if(t.name==='Detail fields'){
  headers=[...headers,'Product URL','Shipping','Coupon','Specifications'];rows=rows.map((r,i)=>[...r,a.details[i]?.source?.url,a.details[i]?.product?.shipping,a.details[i]?.product?.coupon,a.details[i]?.product?.specifications]);
 }
 if(t.name==='Risks'){headers=headers.slice(0,4);rows=rows.map(r=>r.slice(0,4));}
 if(t.name==='Feature claims')rows=rows.map(r=>[...r.slice(0,6),'Seller claims; not performance tested']);
 if(t.name==='Rank sources')rows=rows.map(r=>[...r.slice(0,7),'Observed route and bounded page sample; does not establish complete category coverage.']);
 table(t.name,headers,rows);
}
const entry=[
 ['01 · Define','US core camera SKU','USD 69.99 proposed','Physical capture button, visible recording state and phone export','Product specification, sample test flow and supported-phone list','Approve the core capture-to-phone experience'],
 ['02 · Launch test','One core configuration','USD 59.99–89.99 planning corridor','Real recording footage, export walkthrough and clear package contents','Listing media, setup instructions and support issue taxonomy','Use the same promise in product, listing and support'],
 ['03 · Extend','UK version','GBP 59.99 proposed','Reuse proven hardware; localize packaging and support','UK-specific content and delivery/currency evidence','Expand after the core platform is stable'],
 ['04 · Localize','Japan version','JPY 9,980 proposed','Japanese onboarding, compatibility and fit information','Japanese operating guide and local support workflow','Treat localization as part of the product'],
 ['05 · Upgrade','Storage, lens or accessory variants','No fixed price','Make the upgrade visible and understandable','Version comparison and differentiated content','Add variants after the core SKU works'],
 ];
 table('SKU and entry plan',['Stage','SKU / market','Planning price','Product and content action','Deliverable','Decision'],entry);
 const factors=[
 ['Market capacity',20,null,'Unassessed','39/67 US camera listings show labels; visible monthly lower bound 10,950.','No complete market denominator; no capacity score inferred.'],
 ['Competition',20,65,'Analyst score','US camera median 31 reviews; 20 low-review listings carry purchase labels.','65 when >=10 low-review label-bearing listings and median reviews <100.'],
 ['Profit',20,null,'Excluded','Excluded at user request.','Weight remains recorded and is not redistributed.'],
 ['Differentiation',15,75,'Analyst score','Three reviewed camera-glasses cases point to export, app instructions or battery experience.','75 for >=2 documented same-type cases; direction clarity, not prototype performance.'],
 ['Buyer pain clarity',10,80,'Analyst score','Six individually summarized cases, including three camera-glasses cases in the original study.','80 for >=3 concrete same-type cases; does not estimate prevalence.'],
 ['Supply feasibility',10,null,'Unassessed','Product requirements defined; no supplier prototype or delivery record.','No feasibility score inferred from competitor availability.'],
 ['Compliance / IP',5,null,'Unassessed','No proposed-model documentation supplied.','Risk controls do not establish regulatory approval.'],
 ];
const sc=table('Opportunity score',['Factor','Original weight','Analyst score 0–100','Weighted points','Assessed weight','Status','Evidence','Scoring basis'],factors.map(x=>[x[0],x[1],x[2],null,null,x[3],x[4],x[5]]));
sc.getRange('C8:C14').format.fill=C.gold;sc.getRange('C8:C14').format.font.color='#1764A2';sc.getRange('C10').format.fill='#E8ECEF';
for(let r=8;r<=14;r++){
 if(r!==10)sc.getRange(`F${r}`).formulas=[[`=IF(ISNUMBER(C${r}),"Analyst score","Unassessed")`]];
 sc.getRange(`D${r}`).formulas=[[`=IF(F${r}="Excluded","Excluded",IF(ISNUMBER(C${r}),B${r}*C${r}/100,"Unassessed"))`]];
 sc.getRange(`E${r}`).formulas=[[`=IF(F${r}="Excluded",0,IF(ISNUMBER(C${r}),B${r},0))`]];
}
sc.getRange('A17').values=[['Partial points / assessed weight']];sc.getRange('D17').formulas=[['=SUM(D8:D14)']];sc.getRange('E17').formulas=[['=SUM(E8:E14)']];sc.getRange('G17').values=[['Not a score out of 100; full-score entry thresholds do not apply.']];sc.getRange('G17:H18').merge();sc.getRange('G17:H18').format.wrapText=true;sc.getRange('D8:D17').setNumberFormat('0.00');
sc.getRange('C8:C14').dataValidation={rule:{type:'decimal',operator:'between',formula1:0,formula2:100}};
const sample=sheets['Product samples'];let imageCount=0;
for(let i=0;i<a.rows.length;i++){
 const id=manifest.samples?.[i]||manifest.products[`${a.rows[i].market}:${a.rows[i].asin}`],im=manifest.images[id];
 if(im){const m=await sharp(Buffer.from(im.data.split(',')[1],'base64')).metadata();const ratio=Math.min(100/m.width,85/m.height);sample.images.add({dataUrl:im.data,anchor:{from:{row:i+7,col:2,rowOffsetPx:8,colOffsetPx:6},extent:{widthPx:Math.round(m.width*ratio),heightPx:Math.round(m.height*ratio)}}});imageCount++;}
}
function chart(sheet,title,source,start,end){
 const c=sheet.charts.add('bar',source);c.title=title;c.setPosition(start,end);c.titleTextStyle.typeface='Arial';c.titleTextStyle.fontSize=14;c.xAxis={axisType:'textAxis',textStyle:{typeface:'Arial',fontSize:11}};c.yAxis={numberFormatCode:'0',numberFormatSourceLinked:false,textStyle:{typeface:'Arial',fontSize:11}};c.legend={position:'bottom',textStyle:{typeface:'Arial',fontSize:11}};
 c.series.items.forEach((s,i)=>s.fill=i?'#9CBCC3':C.teal);return c;
}
const dash=sheets['Decision dashboard'];dash.showGridLines=false;dash.tabColor=C.teal;
dash.getRange('A1:P66').format={font:{name:'Arial',size:11,color:C.ink},rowHeight:24,columnWidth:10,fill:C.white,verticalAlignment:'center'};
dash.mergeCells('B2:O3');dash.getRange('B2').values=[['AI GLASSES | PRODUCT OPPORTUNITY']];dash.getRange('B2:O3').format={fill:C.deep,font:{name:'Arial',size:16,bold:true,color:C.white}};
dash.mergeCells('B5:O6');dash.getRange('B5').values=[['Lead with one US everyday camera-glasses SKU, built around recording and straightforward phone export.']];dash.getRange('B5:O6').format.wrapText=true;dash.getRange('B5:O6').format.font={name:'Arial',size:14,bold:true,color:C.deep};
for(const [range,label,value] of [['B8:D8','PRODUCT RECORDS',1761],['F8:H8','SUCCESSFUL DETAILS',1005],['J8:L8','US CAMERA MEDIAN',66.99],['N8:O8','SITES',9]]){
 dash.mergeCells(range);dash.getRange(range).values=[[label]];dash.getRange(range).format.font={name:'Arial',size:10,bold:true,color:C.muted};let next=range.replaceAll('8','9');dash.mergeCells(next);dash.getRange(next).values=[[value]];dash.getRange(next).format.font={name:'Arial',size:16,bold:true,color:C.teal};if(value===66.99)dash.getRange(next).setNumberFormat('"USD "0.00');
}
dash.mergeCells('B11:O12');dash.getRange('B11').values=[['Proposed US planning price: USD 69.99. Capture: 21–22 November 2026. Purchase labels describe observed lower-bound signals; profit modeling is excluded.']];dash.getRange('B11:O12').format.wrapText=true;dash.getRange('B11:O12').format.fill=C.pale;
const market=sheets['Market signals'];chart(dash,'Camera entry signals by site',[market.getRange('B7:B16'),market.getRange('F7:F16')],'B14','I29');
const review=sheets['Review themes'];chart(dash,'Low-star review themes (mentions)',[review.getRange('A7:A15'),review.getRange('B7:B15')],'J14','Q29');
const price=sheets['Price bands'];chart(dash,'US price bands (observed listings)',[price.getRange('C7:C13'),price.getRange('D7:D13')],'B31','I46');
const overview=sheets['Overview'];chart(dash,'Nine-site sample and detail coverage',[overview.getRange('A7:A16'),overview.getRange('D7:D16'),overview.getRange('G7:G16')],'J31','Q46');
dash.mergeCells('B48:O49');dash.getRange('B48').values=[['READING PATH | Conclusions → Opportunities → Product definition → SKU and entry plan → Opportunity score → Go No-Go. Full sample and source sheets follow the analysis.']];dash.getRange('B48:O49').format.wrapText=true;dash.getRange('B48:O49').format.fill=C.pale;
dash.mergeCells('B51:O52');dash.getRange('B51').values=[['Opportunity score restores the original seven factors. Only supported dimensions are scored: 32.25 points over 45 assessed weight. Missing factors stay unassessed; the excluded profit weight is not redistributed.']];dash.getRange('B51:O52').format.wrapText=true;
dash.getRange('B51').values=[['Opportunity score restores the original seven factors. See that sheet for editable analyst scores and calculated partial points. Missing factors stay unassessed; the excluded profit weight is not redistributed.']];
dash.getRange('B9').formulas=[["=SUM(Overview!D8:D16)"]];dash.getRange('F9').formulas=[["=SUM(Overview!G8:G16)"]];dash.getRange('J9').formulas=[["=Competition!G8"]];dash.getRange('N9').formulas=[["=COUNTA(Overview!A8:A16)"]];
dash.getRange('B54').values=[['WORKBOOK NAVIGATION']];dash.getRange('B54').format.font.bold=true;
order.slice(1).forEach((n,i)=>{const row=56+Math.floor(i/2),left=i%2?'J':'B',right=i%2?'O':'G';dash.mergeCells(`${left}${row}:${right}${row}`);dash.getRange(`${left}${row}`).formulas=[[`=HYPERLINK("#'${n}'!A1","${n}")`]];dash.getRange(`${left}${row}:${right}${row}`).format.font.color=C.teal;});
dash.freezePanes.freezeRows(3);
specs['Decision dashboard']={last:68,end:'Q'};
await wb.recalculate();
assert.equal(sc.getRange('D17').values[0][0],32.25);assert.equal(sc.getRange('E17').values[0][0],45);
sc.getRange('C9').values=[[0]];await wb.recalculate();assert.equal(sc.getRange('D17').values[0][0],19.25);sc.getRange('C9').values=[[65]];await wb.recalculate();
assert.equal(sc.getRange('D17').values[0][0],32.25);assert.equal(imageCount,1761);
assert.equal(dash.getRange('B9').values[0][0],1761);assert.equal(dash.getRange('F9').values[0][0],1005);
sc.getRange('C10').values=[[100]];await wb.recalculate();assert.equal(sc.getRange('D17').values[0][0],32.25);sc.getRange('C10').values=[[null]];await wb.recalculate();
await fs.mkdir(outputDir,{recursive:true});await (await SpreadsheetFile.exportXlsx(wb)).save(out);console.log(JSON.stringify({output:out,sheets:order.length,images:imageCount,charts:4,partialScore:32.25}));
for(const n of order){
 try{const range=n==='Decision dashboard'?'A1:Q68':`A1:${col(Math.min(specs[n].headers.length-1,7))}${Math.min(specs[n].last,11)}`;const image=await wb.render({sheetName:n,range,scale:1,format:'png'});await fs.writeFile(path.join(qa,n.replaceAll(' ','_')+'.png'),new Uint8Array(await image.arrayBuffer()));console.log('rendered',n);}catch(e){console.log('render-error',n,e.message);throw e;}
}
const scorePreview=await wb.render({sheetName:'Opportunity score',range:'A12:H18',scale:1,format:'png'});await fs.writeFile(path.join(qa,'Score_totals.png'),new Uint8Array(await scorePreview.arrayBuffer()));
await fs.writeFile(path.join(qa,'checks.json'),JSON.stringify({sheets:order.length,images:imageCount,charts:4,partialScore:sc.getRange('D17').values[0][0],assessedWeight:sc.getRange('E17').values[0][0]},null,2));
