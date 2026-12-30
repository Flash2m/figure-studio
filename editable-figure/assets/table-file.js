// Offline delimited text and Open XML worksheets. Only cell values are read.
// No formula evaluation, remote relationships, executable content or HTML.
const inputLimit=48*1024*1024, cellLimit=2500000;
function validateHeader(names) {
  const list=names.map(x=>String(x??"").trim()), used=new Set();
  if (!list.length) throw Error("第一行需要列名。");
  for (const [i,key] of list.entries()) {
    if (!key || ["constructor","prototype","__proto__"].includes(key)) throw Error("第 "+(i+1)+" 列的列名为空或不可用。");
    if (used.has(key)) throw Error("重复的列名「"+key+"」，请在文件中区分。");
    used.add(key);
  }
  return list;
}
function matrixInput(matrix, notice="", sparse=false) {
  let first=matrix.findIndex(row=>row.some(x=>x!=null&&String(x).trim()!==""));
  if (first<0) throw Error("表中没有可读内容。");
  const head=Array.from(matrix[first]);
  if (sparse) while (head.length && !String(head.at(-1)??"").trim()) head.pop();
  const names=validateHeader(head), rows=[];
  for (let n=first+1; n<matrix.length; n++) {
    const row=matrix[n];
    if (!row.some(x=>x!=null&&String(x).trim()!=="")) continue;
    if (sparse && row.length>names.length && !row.slice(names.length).some(x=>x!=null&&x!=="")) row.length=names.length;
    if (row.length>names.length || (!sparse && row.length!==names.length))
      throw Error("第 "+(n+1)+" 行与表头列数不同。请检查分隔符、引号或表头行。");
    rows.push(row);
  }
  if (!rows.length) throw Error("表头下至少需要一行记录。");
  return {names,rows,notice};
}
function textTable(raw, sep="") {
  const text=raw.replace(/^\ufeff/,"").replace(/\r\n?/g,"\n");
  if (!sep) {
    const head=text.trimStart().split(/[\r\n]/,1)[0].replace(/"(?:[^"]|"")*"/g,"");
    sep=["\t",",",";"].sort((a,b)=>head.split(b).length-head.split(a).length)[0];
  }
  let quoted=false, closed=false, value="", row=[], count=0;
  const matrix=[];
  for (let i=0;i<=text.length;i++){
    const ch=i<text.length?text[i]:"\n";
    if (quoted) {
      if (ch==='"') {
        if (text[i+1]==='"') { value+='"';i++; }
        else {quoted=false;closed=true;}
      } else value+=ch;
    } else if (ch===sep||ch==="\n"||ch==="\r") {
      if (++count>cellLimit) throw Error("表格太大，请拆分后导入。");
      row.push(value);value="";closed=false;
      if (ch!==sep) {
        if (ch==="\r"&&text[i+1]==="\n") i++;
        matrix.push(row);row=[];
      }
    } else if (ch==='"' && !value && !closed) quoted=true;
    else if (!closed) value+=ch;
    else if (ch.trim()) throw Error("第 "+(matrix.length+1)+" 行引号后的内容无法识别。");
  }
  if (quoted) throw Error("文件末尾仍有未闭合的引号。");
  return matrixInput(matrix);
}
function decodeText(bytes) {
  const bom=bytes[0]*256+bytes[1];
  if (bom===65534||bom===65279) return new TextDecoder(bom===65534?"utf-16le":"utf-16be").decode(bytes);
  try{return new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
  catch{return new TextDecoder("gb18030",{fatal:true}).decode(bytes);}
}
function tableArchive(bytes) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  let end=bytes.length-22;
  while (end>=0 && end>=bytes.length-65557 && u32(end)!==0x06054b50) end--;
  if (end<0 || u32(end)!==0x06054b50) throw Error("工作簿损坏、加密或不是 XLSX，请另存为普通 XLSX 或 CSV。");
  const entries=new Map();
  let at=u32(end+16), size=0;
  for (let i=0;i<u16(end+10);i++){
    if (at+46>end || u32(at)!==0x02014b50) throw Error("无法读取工作簿目录。");
    const n=u16(at+28), path=decodeText(bytes.subarray(at+46,at+46+n));
    const item={method:u16(at+10),packed:u32(at+20),bytes:u32(at+24),pos:u32(at+42)};
    if ((u16(at+8)&1) || entries.has(path)) throw Error("不支持加密工作簿或重复条目。");
    if ((size+=item.bytes)>160*1024*1024 || item.bytes>64*1024*1024) throw Error("工作簿展开后太大，请将所需工作表另存为 CSV。");
    entries.set(path,item);
    at+=46+n+u16(at+30)+u16(at+32);
  }
  async function read(path,optional=false) {
    const item=entries.get(path);
    if (!item && optional) return null;
    if (!item || item.pos+30>end || u32(item.pos)!==0x04034b50) throw Error("未找到工作簿部件 "+path);
    const start=item.pos+30+u16(item.pos+26)+u16(item.pos+28);
    if (start+item.packed>end) throw Error("工作簿部件不完整。");
    let body=bytes.subarray(start,start+item.packed);
    if (item.method===8) {
      if (!window.DecompressionStream) throw Error("浏览器不支持工作簿解压，请用新版浏览器或导入 CSV。");
      const stream=new Blob([body]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      body=new Uint8Array(item.bytes); let p=0;
      for(;;) {
        const part=await stream.read();
        if(part.done) break;
        if(p+part.value.length>body.length) {await stream.cancel(); throw Error("工作簿展开长度异常。");}
        body.set(part.value,p);p+=part.value.length;
      }
      if (p!==body.length) throw Error("工作簿数据不完整。");
    } else if (item.method!==0) throw Error("不支持此工作簿压缩方式，请另存为 CSV。");
    const xml=decodeText(body);
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error("工作簿含不支持的 XML 声明。");
    const doc=new DOMParser().parseFromString(xml,"application/xml");
    if (doc.querySelector("parsererror")) throw Error("工作簿 XML 无法解析。");
    return doc;
  }
  return read;
}
async function xlsxSheets(bytes) {
  const read=tableArchive(bytes);
  const tags=(node,tag)=>node?[...node.getElementsByTagNameNS("*",tag)]:[];
  const attr=(el,k)=>el.getAttribute(k);
  const str=el=>tags(el,"t").filter(t=>t.parentNode.localName!=="rPh").map(t=>t.textContent).join("");
  const book=await read("xl/workbook.xml"), rel=await read("xl/_rels/workbook.xml.rels");
  const links=new Map(tags(rel,"Relationship").filter(r=>attr(r,"TargetMode")!=="External" && attr(r,"Type")?.endsWith("/worksheet"))
    .map(r=>[attr(r,"Id"),attr(r,"Target")]));
  const paths=tags(book,"sheet").map(s=>{
    const id=[...s.attributes].find(a=>a.localName==="id")?.value;
    const target=links.get(id);
    if (!target || target.includes("..") || target.includes(":")) return null;
    return {name:attr(s,"name"),path:target.startsWith("/")?target.slice(1):"xl/"+target.replace(/^\.\//,"")};
  }).filter(Boolean);
  if (!paths.length) throw Error("未找到可读取的本地工作表。");
  const strings=tags(await read("xl/sharedStrings.xml",true),"si").map(str);
  return {sheets:paths.map(v=>v.name),async table(i){
    const doc=await read(paths[i].path);
    let count=0,formulas=0;
    const matrix=[];
    for (const item of tags(doc,"row")) {
      const row=[];
      for (const cell of tags(item,"c")) {
        if (++count>cellLimit) throw Error("工作表太大，请拆分后导入。");
        const ref=attr(cell,"r")||"";
        const letters=ref.match(/^[A-Z]+/)?.[0];
        const col=letters?[...letters].reduce((a,ch)=>26*a+ch.charCodeAt(0)-64,0)-1:row.length;
        if (col>=16384) throw Error("列号超出工作表范围。");
        const t=attr(cell,"t"), val=tags(cell,"v")[0]?.textContent;
        if (tags(cell,"f").length) {
          if (val==null||val==="") throw Error("单元格 "+ref+" 没有缓存的公式值。请先在 Excel 中重算并保存或粘贴为值。");
          formulas++;
        }
        if (t==="e") throw Error("单元格 "+ref+" 含错误值 "+val+"。");
        if (t==="s" && strings[Number(val)]==null) throw Error("单元格 "+ref+" 的文字索引无效。");
        row[col]=t==="s"?strings[Number(val)]:t==="inlineStr"?str(cell):t==="b"?(val==="1"?"true":"false"):val??"";
      }
      matrix.push(row);
    }
    return matrixInput(matrix,"读取单元格底值，日期和前导零请先存为文本。"+(formulas?"含 "+formulas+" 个公式缓存值，未重新计算。":""),true);
  }};
}
async function localTable(file) {
  if (!file || !file.size || file.size>inputLimit) throw Error("请选择非空且不超过 48 MiB 的本地文件。");
  if (/\.xls$/i.test(file.name)) throw Error("旧版 XLS 请先另存为 XLSX 或 CSV。");
  const bytes=new Uint8Array(await file.arrayBuffer());
  if (/\.xlsx$/i.test(file.name)) return xlsxSheets(bytes);
  const raw=decodeText(bytes);
  if (/\.json$/i.test(file.name)) {
    const rows=JSON.parse(raw);
    if (!Array.isArray(rows) || !rows.length || rows.some(o=>!o || typeof o!=="object" || Array.isArray(o)))
      throw Error("请选择由行对象组成的 JSON 数组，或改用 CSV。");
    const fields=[...new Set(rows.flatMap(o=>Object.keys(o)))];
    const names=validateHeader(fields);
    if (names.length*rows.length>cellLimit) throw Error("记录过多，请拆分导入。");
    return {sheets:[],table:()=>({names,rows:rows.map(o=>fields.map(k=>Object.hasOwn(o,k)?o[k]:undefined))})};
  }
  return {sheets:[],table:()=>textTable(raw,/\.tsv$/i.test(file.name)?"\t":"")};
}
