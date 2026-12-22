// Public study. Only the pinned aggregate file may enter this workbook.
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const folder=fileURLToPath(new URL('../examples/ai-glasses-case/',import.meta.url));
const source=(await fs.readFile(path.join(folder,'analysis.json'),'utf8')).replaceAll('\r\n','\n');
assert.equal(createHash('sha256').update(source).digest('hex'),'7ce3004480010675c40145e1469e43adf037d61b1e1ed5f604e27c535e7f4507');
const a=JSON.parse(source),u=a.US;
const wb=Workbook.create();
const navy='#133746', ink='#1A3744',teal='#08776E',light='#E7F4F0', muted='#415E6D',
 blue='#185EAA',gold='#FEEDCF',white='#FFFFFF';
const money='"$"#,##0.00', pct='0.0%',num='#,##0';
const font=(color=ink,size=11,bold=false)=>({name:'Arial',color,size,bold});
function strip(s,row,value,fill=light,color=ink,size=11,height=30,bold=false){
 const ref='A'+row+':F'+row;
 s.mergeCells(ref);
 s.getRange('A'+row).values=[[value]];
 s.getRange(ref).format={fill,font:font(color,size,bold),wrapText:true,verticalAlignment:'center',rowHeight:height};
}
function sheet(name,title,subtitle,widths,end){
 const s=wb.worksheets.add(name);
 s.showGridLines=false;s.tabColor=teal;
 s.getRange('A1:F'+end).format={fill:white,font:font(),rowHeight:24,verticalAlignment:'center'};
 widths.forEach((w,i)=>{const c='ABCDEF'[i];s.getRange(c+'1:'+c+end).format.columnWidth=w;});
 strip(s,1,'  AI GLASSES     /     21–22 NOV 2026 UTC     /     HISTORICAL STUDY',navy,'#ADE0D5',10,23,true);
 strip(s,2,'  '+title,navy,white,17,38,true);
 strip(s,3,'  '+subtitle,light,muted,11,32);
 s.freezePanes.freezeRows(3);
 return s;
}
function table(s,row,header,body){
 const h=s.getRange('A'+row+':F'+row);
 h.values=[header];h.format={fill:teal,font:font(white,10,true),wrapText:true,verticalAlignment:'center',rowHeight:34};
 body.forEach((r,i)=>{
  const t=i+row+1,x=s.getRange('A'+t+':F'+t);
  x.values=[r];x.format={fill:i%2?white:'#F1F7F7',font:font(blue,11),verticalAlignment:'center',wrapText:true,rowHeight:29};
  s.getRange('A'+t).format.font=font(ink,11,true);s.getRange('B'+t+':C'+t).setNumberFormat(num);
 });
}
function fx(s,cell,x,format=num){
 const r=s.getRange(cell);r.formulas=[['='+x]];r.setNumberFormat(format);r.format.font=font(ink,11,true);
}
function chart(s,title,src,from,to){
 const c=s.charts.add('bar',src);c.title=title;c.setPosition(from,to);
 c.titleTextStyle.fontSize=13;c.xAxis={axisType:'textAxis',textStyle:{fontSize:10}};
 c.yAxis={numberFormatCode:'0',numberFormatSourceLinked:false,textStyle:{fontSize:10}};
 c.legend={position:'bottom',textStyle:{fontSize:10}};
 c.series.items.forEach((x,i)=>x.fill=i?teal:'#9BB6C0');return c;
}
const decision=sheet('Decision','Hold launch. Test one phone workflow.','US camera listings • Observed label coverage by rating or review count',[27,15,15,17,17,26],24);
const price=sheet('Prices','Where does the prototype fit?','USD listing prices • A price anchor is a hypothesis about the offer',[26,16,15,18,18,23],27);
const reach=sheet('Coverage','Coverage varied sharply by site','Unique pairs count a product once per site. Successful detail checks use the same denominator.',[23,19,20,19,18,17],29);
const notes=sheet('Evidence','Why test file export?','Review themes from eight non-US sites • Three stars or fewer • Overlapping tags',[29,16,18,16,14,24],23);
const group=(label,r,comment)=>[label,r.listings,r.labelled,null,r.medianUSD,comment];
table(decision,5,['US sample','Listings','Labelled','Label share','Median USD','Interpretation'],[
 group('Below 50',u.below50,'Lower count'),
 group('50 or more',u.atLeast50,'Higher count'),
 ['All camera listings',null,null,null,u.all.medianUSD,'Original group']
]);
for(const c of ['B','C'])fx(decision,c+'8','SUM('+c+'6:'+c+'7)');
for(const i of [6,7,8])fx(decision,'D'+i,'C'+i+'/B'+i,pct);
decision.getRange('E6:E8').setNumberFormat(money);
decision.getRange('A8:F8').format.fill=light;
decision.getRange('F6:F8').format.horizontalAlignment='center';
decision.getRange('A10').values=[['Gap in percentage points']];decision.getRange('A10').format.font=font(ink,10,true);
fx(decision,'B10','(D7-D6)*100','0.0');
decision.mergeCells('C10:F10');decision.getRange('C10').values=[['Higher-count share less lower-count share']];
decision.getRange('A10:F10').format.fill=gold;
decision.getRange('C10:F10').format.horizontalAlignment='center';
chart(decision,'Listings with a visible monthly label',decision.getRange('A5:C7'),'A12','F19');
strip(decision,20,'  Meaning  /  The lower-count group has fewer labels proportionally. Counts do not establish product age or launch odds.',light,ink,11,38);
strip(decision,21,'  Trial  /  Ask first-time users to record, transfer and find a clip on the same phone. Compare time, errors and unaided completion with another model.',white,ink,11,42);
strip(decision,22,'  Stop rule  /  Drop the claim if both products perform equally well. Test price acceptance separately before committing to stock.',gold,ink,11,40);
strip(decision,23,'  Read next  /  Prices covers exclusions. Coverage shows sampling depth. Evidence explains the source limits.',white,muted,10,32);
strip(decision,24,'  Blue numbers come from the historical summary. Dark calculated numbers use worksheet formulas.',light,muted,10,27);
const labels=['Below $60','$60 to below $100','$100 or more'];
table(price,5,['US band','Listings','Labelled','Sample share','Median USD','Label share'],u.bands.map((r,i)=>group(labels[i],r,null)));
for(const i of [6,7,8]){
 fx(price,'D'+i,'B'+i+'/Decision!B8',pct);fx(price,'F'+i,'C'+i+'/B'+i,pct);
}
price.getRange('E6:E8').setNumberFormat(money);
table(price,10,['Separate selection','Listings','Labelled','Label share','Median USD','Median shift'],[
 group('Successful details',u.detailOK,null),group('Clearer category',u.withoutTwoAmbiguous,null),group('No deal badge',u.withoutDealBadge,null)]);
for(const i of [11,12,13]){
 fx(price,'D'+i,'C'+i+'/B'+i,pct);fx(price,'F'+i,'E'+i+'-Decision!E8',money);
}
price.getRange('E11:E13').setNumberFormat(money);
strip(price,14,'  Each row starts from the original 67. The clearer category drops phone shutter and voice recording cases. No deal badge excludes 33 Black Friday listings.',light,ink,11,40);
chart(price,'US listing counts by price band',price.getRange('A5:C8'),'A16','F23');
table(price,24,['Distinct observations','Search USD','Offer USD','Difference','Concept USD','Concept vs median'],
 [['Single price conflict',u.searchUSD,u.detailOfferUSD,null,u.conceptUSD,null]]);
price.getRange('B25:F25').setNumberFormat(money);
fx(price,'D25','C25-B25',money);fx(price,'F25','E25-Decision!E8',money);
strip(price,26,'  The two amounts for one item conflict. The final price is unknown. The separate concept price had just one exact match and that detail check failed.',gold,ink,11,41);
strip(price,27,'  Reported medians are inputs. They require the original price observations to reconstruct. Half cents round up.',white,muted,10,31);
table(reach,5,['Site','Site–item pairs','Successful pairs','Success rate','Raw rows','Extra rows'],
 a.sites.map(r=>[r.site,r.pairs,r.details,null,r.rows,null]));
reach.getRange('A15').values=[['All sites']];reach.getRange('A15:F15').format.fill=light;
for(const c of ['B','C','E'])fx(reach,c+'15','SUM('+c+'6:'+c+'14)');
for(let i=6;i<=15;i++){fx(reach,'D'+i,'C'+i+'/B'+i,pct);fx(reach,'F'+i,'E'+i+'-B'+i);}
chart(reach,'Distinct pairs and successful details by site',reach.getRange('A5:C14'),'A17','F27');
strip(reach,28,'  One German pair appears twice. The totals use distinct site–item pairs. Repeat attempts do not increase the success count.',light,ink,11,39);
strip(reach,29,'  Sampling depth reflects collection choices. Higher coverage cannot establish higher demand.',gold,ink,11,33);
table(notes,5,['Low-star scope','Records','Files / video','Connection','Both','Either theme'],
 [['All groups',a.nonUS.low.records,a.nonUS.low.recording,a.nonUS.low.connection,a.nonUS.low.both,null],
 ['Camera subset',a.nonUS.cameraLow.records,a.nonUS.cameraLow.recording,a.nonUS.cameraLow.connection,a.nonUS.cameraLow.both,null]]);
for(const i of [6,7])fx(notes,'F'+i,'C'+i+'+D'+i+'-E'+i);
notes.getRange('A9:C9').values=[['Distinct reviews',a.nonUS.records,'Low-star share']];
notes.getRange('C9').format.horizontalAlignment='center';notes.getRange('B9').setNumberFormat(num);notes.getRange('B9').format.font=font(blue);fx(notes,'D9','B6/B9',pct);
strip(notes,10,'  Count the overlap once. The camera group sits inside the first row. Mentions are possible test topics, not verified defects.',light,ink,11,38);
strip(notes,12,'  SOURCES AND LIMITS',teal,white,11,28,true);
[
 'Source  /  Archived public Amazon search and detail observations. Cross-site results are descriptive. The US camera group uses one delivery area and USD.',
 'Window  /  '+a.startUTC+'  to  '+a.endUTC+'. All prices and label observations refer to this historical period.',
 'Skydive 浏览器观察（2026-12-20）  /  Only one product identity matched. Delivery to China was unavailable and no price was visible. This cannot establish a historical offer.',
 'Competition  /  Ratings and reviews are cumulative. Monthly labels measure page visibility. Missing labels leave purchase activity unknown.',
 'Scope  /  No matching US review records. Tags may overlap. Sales, demand, conversion, willingness to pay and profit were not measured.',
 'Reproducibility  /  Aggregate counts allow recalculation of shares, gaps and overlap. Independent verification of tags, grouping and price medians requires the underlying study.',
 'Ordinary example  /  A Bluetooth label alone cannot confirm an onboard camera. Keep ambiguous listings outside a strict feature comparison.'
].forEach((v,i)=>strip(notes,13+i,'  '+v,i%2?white:light,ink,11,46));
strip(notes,21,'  PUBLIC EDITION    /    Aggregate counts and original analysis only',navy,white,11,30,true);
// Keep the runtime's diagnostic sidecar outside the public example.
const staging=await fs.mkdtemp(path.join(tmpdir(),'aggregate-workbook-'));
await (await SpreadsheetFile.exportXlsx(wb)).save(path.join(staging,'data.xlsx'));
await fs.copyFile(path.join(staging,'data.xlsx'),path.join(folder,'data.xlsx'));
for(const [s,n] of [[decision,24],[price,27],[reach,29],[notes,21]]){
 if(s!==decision&&!process.env.CASE_QA_DIR)continue;
 const blob=await wb.render({sheetName:s.name,range:'A1:F'+n,scale:1.1,format:'png'});
 const bytes=new Uint8Array(await blob.arrayBuffer());
 if(s===decision)await fs.writeFile(path.join(folder,'workbook-preview.png'),bytes);
 if(process.env.CASE_QA_DIR)await fs.writeFile(path.join(process.env.CASE_QA_DIR,s.name+'.png'),bytes);
}
