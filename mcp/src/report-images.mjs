import fs from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";

// Download only observed public Amazon image URLs. Cache by URL, so repeated
// products/markets share the same bytes in the offline report manifest.
export async function loadReportImages(a,dir) {
 const manifest={version:1,images:{},products:{},samples:[],missing:[]};
 const jobs=new Map();
 for(const r of a.rows||[]){
  const key=r.market+":"+r.asin;
  try{
   const url=new URL(r.image?.url);
   if(url.protocol!=="https:"||url.hostname!=="m.media-amazon.com")throw Error("unsupported image source");
   const id=createHash("sha256").update(url.href).digest("hex").slice(0,24);
   jobs.set(id,url.href);manifest.products[key]??=id;manifest.samples.push(id);
  }catch{manifest.samples.push(null);manifest.missing.push({product:key,reason:"no supported image source"});}
 }
 const cacheDir=path.join(dir,"assets","sample-images");await fs.mkdir(cacheDir,{recursive:true});
 const queue=[...jobs];let cursor=0;
 await Promise.all(Array.from({length:6},async()=>{
  while(cursor<queue.length){
   const [id,url]=queue[cursor++],file=path.join(cacheDir,id+".json");
   let item;try{item=JSON.parse(await fs.readFile(file,"utf8"));}catch{}
   if(item?.source===url&&/^data:image\/(jpeg|png|webp);base64,/.test(item.data||"")){manifest.images[id]=item;continue;}
   try{
    const response=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error("image HTTP "+response.status);
    const type=response.headers.get("content-type")?.split(";")[0];
    if(!["image/jpeg","image/png","image/webp"].includes(type))throw Error("unsupported image format");
    if(Number(response.headers.get("content-length"))>2_000_000)throw Error("image too large");
    const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>2_000_000)throw Error("image too large");
    item={source:url,data:`data:${type};base64,${bytes.toString("base64")}`};
    await fs.writeFile(file,JSON.stringify(item));manifest.images[id]=item;
   }catch(error){manifest.missing.push({source:url,reason:error.message});}
  }
 }));
 // Stable ordering keeps HTML output reproducible, independent of fetch order.
 manifest.images=Object.fromEntries(Object.entries(manifest.images).sort(([a],[b])=>a.localeCompare(b)));
 manifest.coverage={samples:(a.rows||[]).length,withImage:manifest.samples.filter(id=>manifest.images[id]).length,uniqueImages:Object.keys(manifest.images).length};
 await fs.writeFile(path.join(dir,"assets","sample-images.json"),JSON.stringify(manifest));
 const images={_manifest:manifest};
 for(const [key,id] of Object.entries(manifest.products))if(manifest.images[id])images[key]=manifest.images[id].data;
 return images;
}
