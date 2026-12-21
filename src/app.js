import {grayFromRgba,normaliseRoi,autoDividers,laneColumns,measureLanes} from './gel/analysis.js';
import {rotateGray8} from './image/rotate.js';
const $=id=>document.getElementById(id), imageCanvas=$('imageCanvas'), plotCanvas=$('plotCanvas'), ictx=imageCanvas.getContext('2d'), pctx=plotCanvas.getContext('2d');
const loading = { volumes: [], reference: 0, roi: null, profile: null, signals: [] };
function fitCanvas(c,w,h,maxH=560){const cssW=c.clientWidth||800,scale=Math.min(cssW/w,maxH/h,1);c.width=Math.round(w*scale);c.height=Math.round(h*scale);return scale;}
function canvasDisplayMetrics(){const rect=imageCanvas.getBoundingClientRect(),intrinsicW=imageCanvas.width||1,intrinsicH=imageCanvas.height||1,fit=Math.min(rect.width/intrinsicW,rect.height/intrinsicH),width=intrinsicW*fit,height=intrinsicH*fit;return{rect,left:rect.left+(rect.width-width)/2,top:rect.top+(rect.height-height)/2,width,height,canvasToCss:fit};}
function drawImage(){if(!state.raw)return;const scale=fitCanvas(imageCanvas,state.w,state.h);const pix=state.preview;const id=ictx.createImageData(state.w,state.h);for(let i=0;i<pix.length;i++){id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=pix[i];id.data[i*4+3]=255;}const off=document.createElement('canvas');off.width=state.w;off.height=state.h;off.getContext('2d').putImageData(id,0,0);ictx.drawImage(off,0,0,imageCanvas.width,imageCanvas.height);if(state.roi){const r=state.roi,m=canvasDisplayMetrics(),cssToCanvas=m.canvasToCss?1/m.canvasToCss:1,handleRadius=Math.max(4,6*cssToCanvas);if(state.view==='processed' && r.h>=5){
  ictx.fillStyle='rgba(0,155,255,0.55)';
  for(const row of [r.y,r.y+r.h-2]) ictx.fillRect(r.x*scale,row*scale,r.w*scale,2*scale);
}
ictx.strokeStyle='#f8ad32';ictx.lineWidth=Math.max(1,1.5*cssToCanvas);ictx.strokeRect(Math.round(r.x*scale)+.5,Math.round(r.y*scale)+.5,Math.round(r.w*scale),Math.round(r.h*scale));for(const [x,y] of [[r.x,r.y],[r.x+r.w,r.y],[r.x+r.w,r.y+r.h],[r.x,r.y+r.h]]){ictx.beginPath();ictx.arc(x*scale,y*scale,handleRadius,0,Math.PI*2);ictx.fillStyle='#fff';ictx.fill();ictx.strokeStyle='#f08a24';ictx.lineWidth=Math.max(2,2*cssToCanvas);ictx.stroke();}}}
function plotDims(){return {w:plotCanvas.width,h:plotCanvas.height,pad:34,base:plotCanvas.height-28,top:18};}
function drawPlot(){const c=plotCanvas,p=state.profile;if(!p){c.width=Math.max(500,c.clientWidth||500);c.height=330;pctx.clearRect(0,0,c.width,c.height);return;}c.width=Math.max(500,c.clientWidth||500);c.height=330;const d=plotDims(),min=Math.min(...p),max=Math.max(...p),ys=max===min?1:(d.base-d.top)/(max-min),xs=(d.w-d.pad*2)/(p.length-1);pctx.clearRect(0,0,d.w,d.h);pctx.strokeStyle='#77838e';pctx.beginPath();pctx.moveTo(d.pad,d.base);pctx.lineTo(d.w-d.pad,d.base);pctx.stroke();pctx.strokeStyle='#174e6a';pctx.lineWidth=2;pctx.beginPath();p.forEach((v,i)=>{const x=d.pad+i*xs,y=d.base-(v-min)*ys;i?pctx.lineTo(x,y):pctx.moveTo(x,y)});pctx.stroke();state.dividers.forEach((v,i)=>{const x=d.pad+v*xs;pctx.strokeStyle=i===0||i===state.dividers.length-1?'#b7c0c8':'#e98127';pctx.lineWidth=2;pctx.beginPath();pctx.moveTo(x,d.base);pctx.lineTo(x,d.top);pctx.stroke()});state.centers.forEach((v,i)=>{pctx.fillStyle='#174e6a';pctx.fillRect(d.pad+v*xs-2,d.base+7,4,7);pctx.fillText(`L${i+1}`,d.pad+v*xs-8,d.h-7)});$('plotStatus').textContent=`ROI x=${state.roi.x}, y=${state.roi.y}, ${state.roi.w} × ${state.roi.h}px · ${state.centers.length} lanes`;}
function updateMeasurements(b) {
  b.details = measureLanes(b.columns,b.dividers);
  b.values = b.details.map(row=>row.net);
}
function updateLoadingAmounts() {
  if (!loading.profile) return;
  const shared = $('sameVolume').checked;
  const common = $('commonVolume').value;
  const reference = loading.signals[loading.reference];
  for (const [i, row] of Array.from($('loadingBody').rows).entries()) {
    const signal = loading.signals[i];
    const factor = signal > 0 && reference > 0 ? reference / signal : NaN;
    const field = row.cells[3].firstElementChild;
    const value = shared ? common : (loading.volumes[i] ?? common);
    field.readOnly = shared;
    if (field.value !== value) field.value = value;
    const volume = Number(value);
    row.cells[4].textContent = Number.isFinite(factor) ? formatAmount(factor) : '—';
    const next = factor * volume;
    row.cells[5].textContent = volume > 0 && Number.isFinite(next) ? formatAmount(next) : '—';
  }
}

function formatAmount(value) {
  return Number(value.toPrecision(5)).toString();
}

function renderLoading() {
  const body = $('loadingBody');
  if (!loading.profile) {
    body.innerHTML = '<tr><td colspan="6">请先分析内参图片，多图时需指定内参</td></tr>';
    return;
  }
  body.innerHTML = loading.signals.map((signal, i) => `<tr>
    <td>${i + 1}</td>
    <td><input type="radio" name="loadingReference" aria-label="以泳道 ${i + 1} 为基准" ${loading.reference === i ? 'checked' : ''}></td>
    <td>${signal ?? '—'}</td>
    <td><input type="number" min="0" step="any" placeholder="输入体积" aria-label="泳道 ${i + 1} 本次体积（µL）"></td>
    <td></td><td></td></tr>`).join('');
  updateLoadingAmounts();
}

$('sameVolume').addEventListener('change', () => {
  $('commonVolumeLabel').hidden = !$('sameVolume').checked;
  updateLoadingAmounts();
});
$('commonVolume').addEventListener('input', updateLoadingAmounts);

$('loadingBody').addEventListener('input', event => {
  const input = event.target;
  const lane = input.closest('tr').sectionRowIndex;
  if (input.type === 'radio') loading.reference = lane;
  else loading.volumes[lane] = input.value;
  updateLoadingAmounts();
});
function isImageFile(file) {
  return file && (file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i.test(file.name));
}
['originalBtn','processedBtn'].forEach(id=>$(id).addEventListener('click',()=>{state.view=id==='originalBtn'?'original':'processed';$('originalBtn').classList.toggle('active',state.view==='original');$('processedBtn').classList.toggle('active',state.view==='processed');drawImage()}));
$('rotateBtn').addEventListener('click',applyRotation);$('angleInput').addEventListener('keydown',e=>{if(e.key==='Enter')applyRotation();});
function imagePoint(e){const m=canvasDisplayMetrics(),x=(e.clientX-m.left)*state.w/m.width,y=(e.clientY-m.top)*state.h/m.height;return{x,y,inside:x>=0&&x<=state.w&&y>=0&&y<=state.h};}
function roiHandleAt(p,r){
  const m=canvasDisplayMetrics();
  if(!m.width||!m.height)return null;
  const scaleX=m.width/state.w,scaleY=m.height/state.h,hitRadius=18;
  let nearest=null,nearestDistance=Infinity;
  for(const [name,x,y] of [['nw',r.x,r.y],['ne',r.x+r.w,r.y],['se',r.x+r.w,r.y+r.h],['sw',r.x,r.y+r.h]]){
    const distance=Math.hypot((p.x-x)*scaleX,(p.y-y)*scaleY);
    if(distance<=hitRadius&&distance<nearestDistance){nearest=name;nearestDistance=distance;}
  }
  return nearest;
}
function roiCursor(handle){return handle==='nw'||handle==='se'?'nwse-resize':handle?'nesw-resize':'crosshair';}
function finishImageDrag(e){if(state.drag?.type==='resize'||state.drag?.type==='new')state.drag=null;if(e?.pointerId!==undefined&&imageCanvas.hasPointerCapture(e.pointerId))imageCanvas.releasePointerCapture(e.pointerId);imageCanvas.style.cursor='crosshair';}
imageCanvas.addEventListener('pointerdown',e=>{if(!state.raw)return;e.preventDefault();const p=imagePoint(e),r=state.roi,handle=r&&roiHandleAt(p,r);if(!p.inside&&!handle)return;state.drag=handle?{type:'resize',handle,start:p,roi:{...r}}:{type:'new',start:p};imageCanvas.style.cursor=roiCursor(handle);imageCanvas.setPointerCapture(e.pointerId);});
imageCanvas.addEventListener('pointermove',e=>{const raw=imagePoint(e),d=state.drag;if(!d){const h=state.roi&&roiHandleAt(raw,state.roi);imageCanvas.style.cursor=roiCursor(h);return;}const p={x:Math.max(0,Math.min(state.w,raw.x)),y:Math.max(0,Math.min(state.h,raw.y))};if(d.type==='new')state.roi={x:Math.min(d.start.x,p.x),y:Math.min(d.start.y,p.y),w:Math.abs(p.x-d.start.x),h:Math.abs(p.y-d.start.y)};if(d.type==='resize'){let left=d.roi.x,top=d.roi.y,right=d.roi.x+d.roi.w,bottom=d.roi.y+d.roi.h;if(d.handle.includes('w'))left=Math.max(0,Math.min(right-2,p.x));if(d.handle.includes('e'))right=Math.min(state.w,Math.max(left+2,p.x));if(d.handle.includes('n'))top=Math.max(0,Math.min(bottom-2,p.y));if(d.handle.includes('s'))bottom=Math.min(state.h,Math.max(top+2,p.y));state.roi={x:left,y:top,w:right-left,h:bottom-top};}if(state.profile){invalidate(state);refresh()}else drawImage();});
imageCanvas.addEventListener('pointerup',finishImageDrag);
imageCanvas.addEventListener('pointercancel',finishImageDrag);
imageCanvas.addEventListener('lostpointercapture',finishImageDrag);
$('analyzeBtn').addEventListener('click',analyze);plotCanvas.addEventListener('pointerdown',e=>{if(!state.dividers)return;const r=plotCanvas.getBoundingClientRect(),x=(e.clientX-r.left)*plotCanvas.width/r.width,d=plotDims(),idx=state.dividers.slice(1,-1).findIndex(v=>Math.abs(d.pad+v*(d.w-d.pad*2)/(state.profile.length-1)-x)<12);if(idx>=0)state.drag={type:'divider',idx:idx+1};});plotCanvas.addEventListener('pointermove',e=>{if(!state.drag||state.drag.type!=='divider')return;const r=plotCanvas.getBoundingClientRect(),x=(e.clientX-r.left)*plotCanvas.width/r.width,d=plotDims(),i=state.drag.idx,v=Math.round((x-d.pad)*(state.profile.length-1)/(d.w-d.pad*2));state.dividers[i]=Math.max(state.dividers[i-1]+1,Math.min(state.dividers[i+1]-1,v));drawPlot();renderResults()});plotCanvas.addEventListener('pointerup',()=>state.drag=null);

const bands = [];
let state = {}, reference = null, serial = 0;
const entire = b => ({x:0,y:0,w:b.w,h:b.h});
function previewPixels(raw) {
  if (raw.BYTES_PER_ELEMENT === 1) return raw;
  let low=65535, high=0;
  for (const value of raw) {
    low=Math.min(low,value);
    high=Math.max(high,value);
  }
  if (low===high) return Uint8ClampedArray.from(raw,v=>v/257);
  return Uint8ClampedArray.from(raw,v=>255*(v-low)/(high-low));
}

function readTiff(data) {
  const pages=UTIF.decode(data);
  if (pages.length!==1) throw Error('请使用单页 TIFF');
  const page=pages[0];
  const bits=page.t258?.[0], photo=page.t262?.[0];
  if (![8,16].includes(bits) || (page.t339?.[0]??1)!==1)
    throw Error('仅支持无符号 8 或 16 位 TIFF');
  if (![1,5,8,32946,32773].includes(page.t259?.[0]??1))
    throw Error('请导出无压缩 TIFF');
  UTIF.decodeImage(data,page);
  const {width:w,height:h}=page;
  if ((page.t277?.[0]??1)!==1 || ![0,1].includes(photo)) {
    if (bits===16) throw Error('请导出单通道 16 位 TIFF');
    return {w,h,raw:grayFromRgba(UTIF.toRGBA8(page))};
  }
  const bytes=page.data;
  if (bytes.length!==w*h*bits/8) throw Error('TIFF 像素长度异常');
  // UTIF converts both TIFF byte orders to little endian before returning data.
  const raw=bits===16 ? new Uint16Array(w*h) : new Uint8ClampedArray(w*h);
  for (let i=0;i<raw.length;i++) {
    const v=bits===16 ? bytes[2*i]+256*bytes[2*i+1] : bytes[i];
    raw[i]=photo===0 ? (2**bits-1)-v : v;
  }
  return {w,h,raw};
}

async function decode(file) {
  let w,h,raw;
  if (/\.(tiff?|raw16)$/i.test(file.name) || /tiff/i.test(file.type)) {
    ({w,h,raw}=readTiff(await file.arrayBuffer()));
  } else {
    const header=new Uint8Array(await file.slice(0,25).arrayBuffer());
    if (header[0]===137 && header[1]===80 && header[24]===16)
      throw Error('请将 16 位 PNG 另存为 16 位单通道 TIFF');
    const img = new Image();
    img.src = URL.createObjectURL(file);
    try {
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w = img.naturalWidth; c.height = h = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'white'; ctx.fillRect(0,0,w,h);
      ctx.drawImage(img,0,0);
      raw = grayFromRgba(ctx.getImageData(0,0,w,h).data);
    } finally { URL.revokeObjectURL(img.src); }
  }
  if (!w || !h || raw.length !== w*h) throw Error('无效图片');
  const preview=previewPixels(raw);
  const thumb = document.createElement('canvas');
  thumb.width = 200; thumb.height = Math.max(1,Math.min(200,Math.round(200*h/w)));
  const ctx = thumb.getContext('2d'), pixels = ctx.createImageData(thumb.width,thumb.height);
  for(let y=0;y<thumb.height;y++) for(let x=0;x<thumb.width;x++) {
    const k = (y*thumb.width+x)*4;
    pixels.data.fill(preview[Math.floor(y*h/thumb.height)*w+Math.floor(x*w/thumb.width)],k,k+3);
    pixels.data[k+3]=255;
  }
  return {raw,preview,bits:raw.BYTES_PER_ELEMENT*8,w,h,thumb,sourceRaw:raw,sourceW:w,sourceH:h,rotation:0,view:'original',
    roi:entire({w,h}),name:++serial+' · '+(file.name || '粘贴图片').replace(/[\r\n\t]/g,' ')};
}

let queue = Promise.resolve();
function addFiles(files) {
  const list = Array.from(files);
  queue = queue.then(async () => {
    const failed = [], added = [];
    $('importStatus').textContent = '正在读取图片…';
    for (const file of list) {
      try { added.push(await decode(file)); }
      catch (error) { failed.push(file.name+'（'+(error.message || '解码失败')+'）'); }
    }
    $('importStatus').textContent = failed.length ? '无法读取：'+failed.join('、') : '';
    bands.push(...added);
    if (added.length) selectBand(added[0]);
  });
}
$('fileInput').onchange = e => { addFiles(e.target.files); e.target.value=''; };
document.addEventListener('paste',e=>{
  const data = e.clipboardData;
  let files = Array.from(data.files).filter(isImageFile);
  if (!files.length) files = Array.from(data.items,i=>i.getAsFile()).filter(isImageFile);
  if (files.length) { e.preventDefault(); addFiles(files); }
});
const batch = document.querySelector('.batch');
document.ondragover = e => {e.preventDefault(); batch.classList.add('over');};
document.ondragleave = e => {if(!e.relatedTarget) batch.classList.remove('over');};
document.ondrop = e => {e.preventDefault(); batch.classList.remove('over'); addFiles(e.dataTransfer.files);};

function selectBand(b) {
  state.drag = null;
  state = b || {};
  $('angleInput').value = state.rotation || 0;
  $('feedback').textContent = '';
  refresh();
}
function renderBands() {
  $('bands').replaceChildren(...bands.map(b=>{
    const row = document.createElement('div');
    row.className = b===reference ? 'band chosen' : 'band';
    row.innerHTML = '<button></button><span></span><label><input type="radio" name="reference"> 内参</label><button>移除</button>';
    const pick = row.firstChild, radio = row.querySelector('input');
    pick.append(b.thumb,b.name);
    pick.classList.toggle('active',b===state);
    pick.onclick = ()=>selectBand(b);
    row.querySelector('span').textContent = b.profile ? '已分析' : '待分析';
    radio.checked = b===reference;
    radio.onchange = ()=>{ reference=b; renderResults(); };
    row.lastChild.onclick = ()=>{
      bands.splice(bands.indexOf(b),1);
      if (reference===b) reference=null;
      if (!bands.length) {loading.volumes=[]; loading.reference=0; serial=0;}
      selectBand(state===b ? bands[0] : state);
    };
    return row;
  }));
}
function invalidate(b) {
  b.details=b.columns=b.profile=b.centers=b.dividers=b.values=null;
}
function resetRegion() {
  if(!state.raw) return;
  state.roi=entire(state);
  invalidate(state);
  refresh();
}
$('full').onclick = resetRegion;
function applyRotation() {
  const a=Number($('angleInput').value);
  if(!state.raw || !Number.isFinite(a) || Math.abs(a)>180) return alert('请上传图片并输入有效角度。');
  const r=rotateGray8(state.sourceRaw,state.sourceW,state.sourceH,a);
  Object.assign(state,{raw:r.pixels,w:r.width,h:r.height,rotation:a,valid:r.valid,preview:previewPixels(r.pixels),view:'original'});
  resetRegion();
}
for(const id of ['laneCount','polarity']) $(id).oninput=()=>{
  bands.forEach(invalidate);
  if(id==='laneCount'){loading.volumes=[]; loading.reference=0;}
  $('feedback').textContent='设置已改变，请重新分析。';
  refresh();
};
function analyze(all=false) {
  const n=Number($('laneCount').value);
  if(!bands.length) return alert('请先添加图片。');
  if(!Number.isInteger(n)||n<1||n>100) return alert('泳道数应为 1 至 100 的整数。');
  const skipped=[];
  for(const b of all===true ? bands : [state]) {
    if(b.profile && all===true) continue; // preserve manual dividers
    const roi=normaliseRoi(b.roi,b.w,b.h);
    if(roi.w<2*n || roi.h<5) {skipped.push(b.name); continue;}
    b.roi=roi;
    b.columns=laneColumns(b.raw,b.w,roi,$('polarity').value==='bright',b.valid);
    b.profile=b.columns.curve;
    const a=autoDividers(b.profile,n);
    b.centers=a.centers;
    b.dividers=a.dividers;
    updateMeasurements(b);
  }
  $('feedback').textContent=skipped.length ? '选区高度至少 5 px，宽度至少为泳道数的 2 倍，请重新框选：'+skipped.join('、') : '请逐图检查泳道分隔线。';
  refresh();
}
$('all').onclick=()=>analyze(true);
function refresh() {
  if(state.raw) drawImage(); else imageCanvas.width=300;
  $('imageMeta').textContent=state.raw ? state.name+' · '+state.bits+' 位'+(state.bits===16?'（预览自动拉伸）':'')+' · '+state.w+' × '+state.h+' px' : '尚未添加图片';
  $('originalBtn').classList.toggle('active',state.view!=='processed');
  $('processedBtn').classList.toggle('active',state.view==='processed');
  if(!state.profile) $('plotStatus').textContent='请检查选区并分析';
  drawPlot();
  renderResults();
}


let tableRows=[], ratioRows=[];
function renderResults() {
  if(state.profile) updateMeasurements(state);
  renderBands();
  const rs=state.details || [];
  $('resultsBody').innerHTML=detailRows().slice(1).map(row=>
    '<tr>'+row.map(value=>'<td>'+value+'</td>').join('')+'</tr>'
  ).join('') || '<tr><td colspan="4">尚无结果</td></tr>';
  const control=reference || (bands.length===1 ? state : null);
  loading.profile=control?.profile;
  loading.signals=control?.values || [];
  renderLoading();

  const targets=reference ? bands.filter(b=>b!==reference) : [];
  const pending=bands.filter(b=>!b.values).length;
  const mode=$('polarity').value==='bright'?'亮带':'暗带';
  const columns=['泳道',...bands.map(b=>b.name+(b===reference?'（内参）':'')+' 校正积分灰度（'+b.bits+' 位，'+mode+'）'),
    ...targets.map(b=>b.name+' / '+reference.name)];
  const n=bands.find(b=>b.values)?.values.length || 0;
  tableRows=[columns];
  ratioRows=[];
  for(let i=0;i<n;i++) {
    const divisor=reference?.values?.[i];
    const ratios=targets.map(b=>divisor>0 && b.bits===reference.bits && b.values?.[i]>0 ? formatAmount(b.values[i]/divisor) : '—');
    ratioRows.push(ratios);
    tableRows.push([i+1,...bands.map(b=>b.values?.[i]??'—'),...ratios]);
  }
  const table=$('comparison');
  table.replaceChildren();
  if(n) tableRows.forEach((cells,i)=>{
    const row=table.insertRow();
    cells.forEach((value,j)=>{
      const cell=document.createElement(i?'td':'th');
      if(j>bands.length) cell.className='ratio';
      cell.textContent=value;
      row.append(cell);
    });
  });
  const messages=[];
  if(!reference) messages.push('请在条带列表中选择内参');
  else messages.push('内参为 '+reference.name);
  if(bands.length<2) messages.push('至少需要两张图才能计算比值');
  if(pending) messages.push(pending+' 张图待分析');
  if(bands.some(b=>b.values?.includes(null))) messages.push('部分泳道覆盖旋转空白，请重新框选');
  if(bands.some(b=>b.values?.some(v=>v!==null && v<=0))) messages.push('部分校正值 ≤ 0，请检查极性和背景行');
  if(new Set(bands.map(b=>b.bits)).size>1) messages.push('位深不同的图片无法直接计算比值');
  if(new Set(bands.filter(b=>b.values).map(b=>b.roi.w+'x'+b.roi.h)).size>1) messages.push('选区尺寸不同，请检查积分范围是否可比');
  $('summary').textContent=messages.join('。');
  $('ratios').disabled=!targets.length || !!pending;
  $('matrix').disabled=$('export').disabled=!n || !!pending;
  $('copyValuesBtn').disabled=$('copyTableBtn').disabled=$('csvBtn').disabled=!rs.length;
}
async function copyRows(rows,button) {
  const text=rows.map(r=>r.join('\t')).join('\n');
  try { await navigator.clipboard.writeText(text); }
  catch {
    const area=document.createElement('textarea');
    area.value=text;document.body.append(area);area.select();
    const ok=document.execCommand('copy');area.remove();
    if(!ok) return alert('复制失败，请导出 CSV。');
  }
  const label=button.textContent;
  button.textContent='已复制';
  setTimeout(()=>button.textContent=label,1000);
}
function saveRows(rows,name) {
  const csv=rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function detailRows() {
  return [['泳道','校正积分灰度','背景均值','信号区均值'],...(state.details||[]).map((r,i)=>[
    i+1,r.net??'—',r.background?.toFixed(4)??'—',r.mean?.toFixed(4)??'—'
  ])];
}
$('ratios').onclick=e=>copyRows(ratioRows,e.currentTarget);
$('matrix').onclick=e=>copyRows(tableRows,e.currentTarget);
$('export').onclick=()=>saveRows(tableRows,'WB-多条带灰度与比值');
$('copyValuesBtn').onclick=e=>copyRows(detailRows().slice(1).map(r=>[r[1]]),e.currentTarget);
$('copyTableBtn').onclick=e=>copyRows(detailRows(),e.currentTarget);
$('csvBtn').onclick=()=>saveRows(detailRows(),'wb-corrected-gray');
window.addEventListener('resize',()=>{drawImage();drawPlot()});
refresh();
