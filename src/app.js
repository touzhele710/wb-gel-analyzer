import {grayFromRgba,approximateLightBackground,profile,normaliseRoi,autoDividers,imageJPeakAreas,imageJPlotDimensions} from './gel/analysis.js';
import {rotateGray8} from './image/rotate.js';
const $=id=>document.getElementById(id), imageCanvas=$('imageCanvas'), plotCanvas=$('plotCanvas'), ictx=imageCanvas.getContext('2d'), pctx=plotCanvas.getContext('2d');
const state={raw:null,processed:null,w:0,h:0,roi:null,view:'original',drag:null,profile:null,dividers:null,centers:null,loadId:0,fileName:'',sourceRaw:null,sourceW:0,sourceH:0,rotation:0};
const loading = { volumes: [], reference: 0, roi: null, profile: null, signals: [] };
const backgroundWorker=new Worker(new URL('./background-worker.js',import.meta.url),{type:'module'});
backgroundWorker.onmessage=({data})=>{if(data.id!==state.loadId)return;if(data.error){$('imageMeta').textContent=`原图已显示；背景校正失败：${data.error}`;return;}state.processed=new Uint8ClampedArray(data.pixels);$('imageMeta').textContent=$('imageMeta').dataset.base+' · 背景校正完成';if(state.view==='processed')drawImage();if(loading.roi){prepareLoadingProfile();renderLoading();}};
backgroundWorker.onerror=()=>{$('imageMeta').textContent='原图已显示；背景校正 Worker 无法启动。请通过本地服务器打开网页。';};
function fitCanvas(c,w,h,maxH=560){const cssW=c.clientWidth||800,scale=Math.min(cssW/w,maxH/h,1);c.width=Math.round(w*scale);c.height=Math.round(h*scale);return scale;}
function canvasDisplayMetrics(){const rect=imageCanvas.getBoundingClientRect(),intrinsicW=imageCanvas.width||1,intrinsicH=imageCanvas.height||1,fit=Math.min(rect.width/intrinsicW,rect.height/intrinsicH),width=intrinsicW*fit,height=intrinsicH*fit;return{rect,left:rect.left+(rect.width-width)/2,top:rect.top+(rect.height-height)/2,width,height,canvasToCss:fit};}
function drawImage(){if(!state.raw)return;const scale=fitCanvas(imageCanvas,state.w,state.h);const pix=state.view==='original'||!state.processed?state.raw:state.processed;const id=ictx.createImageData(state.w,state.h);for(let i=0;i<pix.length;i++){id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=pix[i];id.data[i*4+3]=255;}const off=document.createElement('canvas');off.width=state.w;off.height=state.h;off.getContext('2d').putImageData(id,0,0);ictx.drawImage(off,0,0,imageCanvas.width,imageCanvas.height);if(state.roi){const r=state.roi,m=canvasDisplayMetrics(),cssToCanvas=m.canvasToCss?1/m.canvasToCss:1,handleRadius=Math.max(4,6*cssToCanvas);ictx.strokeStyle='#f8ad32';ictx.lineWidth=Math.max(1,1.5*cssToCanvas);ictx.strokeRect(Math.round(r.x*scale)+.5,Math.round(r.y*scale)+.5,Math.round(r.w*scale),Math.round(r.h*scale));for(const [x,y] of [[r.x,r.y],[r.x+r.w,r.y],[r.x+r.w,r.y+r.h],[r.x,r.y+r.h]]){ictx.beginPath();ictx.arc(x*scale,y*scale,handleRadius,0,Math.PI*2);ictx.fillStyle='#fff';ictx.fill();ictx.strokeStyle='#f08a24';ictx.lineWidth=Math.max(2,2*cssToCanvas);ictx.stroke();}}}
function analyze(){if(!state.raw||!state.roi)return alert('请先上传图片并框选横向 ROI。');const mode=$('backgroundMode').value;if(mode==='subtract'&&!state.processed)return alert('背景校正仍在进行，请在文件名位置显示“背景校正完成”后再分析。');const n=Number($('laneCount').value);if(!Number.isInteger(n)||n<1)return alert('请输入有效泳道数量。');state.roi=normaliseRoi(state.roi,state.w,state.h);state.profile=profile(mode==='subtract'?state.processed:state.raw,state.w,state.roi);const a=autoDividers(state.profile,n);if(state.centers?.length!==n){loading.volumes=[];loading.reference=0;}loading.roi={...state.roi};prepareLoadingProfile();state.dividers=a.dividers;state.centers=a.centers;drawPlot();renderResults();}
function plotDims(){return {w:plotCanvas.width,h:plotCanvas.height,pad:34,base:plotCanvas.height-28,top:18};}
function drawPlot(){const c=plotCanvas,p=state.profile;if(!p){c.width=Math.max(500,c.clientWidth||500);c.height=330;pctx.clearRect(0,0,c.width,c.height);return;}c.width=Math.max(500,c.clientWidth||500);c.height=330;const d=plotDims(),min=Math.min(...p),max=Math.max(...p),ys=max===min?1:(d.base-d.top)/(max-min),xs=(d.w-d.pad*2)/(p.length-1);pctx.clearRect(0,0,d.w,d.h);pctx.strokeStyle='#77838e';pctx.beginPath();pctx.moveTo(d.pad,d.base);pctx.lineTo(d.w-d.pad,d.base);pctx.stroke();pctx.strokeStyle='#174e6a';pctx.lineWidth=2;pctx.beginPath();p.forEach((v,i)=>{const x=d.pad+i*xs,y=d.base-(v-min)*ys;i?pctx.lineTo(x,y):pctx.moveTo(x,y)});pctx.stroke();state.dividers.forEach((v,i)=>{const x=d.pad+v*xs;pctx.strokeStyle=i===0||i===state.dividers.length-1?'#b7c0c8':'#e98127';pctx.lineWidth=2;pctx.beginPath();pctx.moveTo(x,d.base);pctx.lineTo(x,d.top);pctx.stroke()});state.centers.forEach((v,i)=>{pctx.fillStyle='#174e6a';pctx.fillRect(d.pad+v*xs-2,d.base+7,4,7);pctx.fillText(`L${i+1}`,d.pad+v*xs-8,d.h-7)});const q=imageJPlotDimensions(p.length);$('plotStatus').textContent=`ROI x=${state.roi.x}, y=${state.roi.y}, ${state.roi.w} × ${state.roi.h}px · 定量网格 ${q.plotWidth} × ${q.plotHeight}px · ${state.centers.length} lanes`;}
function resultData(){if(!state.profile)return[];return imageJPeakAreas(state.profile,state.dividers);}
function clearLoading() {
  Object.assign(loading, { volumes: [], reference: 0, roi: null, profile: null, signals: [] });
  $('loadingBody').innerHTML = '<tr><td colspan="6">分析内参条带后可计算</td></tr>';
}

function prepareLoadingProfile() {
  loading.profile = state.processed ? profile(state.processed, state.w, loading.roi) : null;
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
    body.innerHTML = '<tr><td colspan="6">需完成背景校正后才能计算上样量</td></tr>';
    return;
  }
  loading.signals = state.dividers.slice(0, -1).map((start, i) => {
    const end = i === state.dividers.length - 2 ? loading.profile.length : state.dividers[i + 1];
    let integral = 0;
    for (let x = start; x < end; x++) integral += loading.profile[x] * loading.roi.h;
    return Math.round(integral);
  });
  body.innerHTML = loading.signals.map((signal, i) => `<tr>
    <td>${i + 1}</td>
    <td><input type="radio" name="loadingReference" aria-label="以泳道 ${i + 1} 为基准" ${loading.reference === i ? 'checked' : ''}></td>
    <td>${signal || '0（无有效信号）'}</td>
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
function renderResults(){const rs=resultData(),tbody=$('resultsBody');tbody.innerHTML=rs.map((r,i)=>`<tr><td>${i+1}</td><td>${r.area.toFixed(3)}</td><td>${r.signal.toFixed(1)}</td></tr>`).join('');renderLoading();}
function setImageFromRgba(rgba,width,height,file){clearLoading();
state.profile=null;state.dividers=null;state.centers=null;drawPlot();
$('resultsBody').innerHTML='<tr><td colspan="3">尚无结果</td></tr>';
$('plotStatus').textContent='请框选条带并分析';
state.w=width;state.h=height;state.fileName=file.name||'clipboard-image';state.raw=grayFromRgba(rgba);state.sourceRaw=state.raw.slice();state.sourceW=width;state.sourceH=height;state.rotation=0;$('angleInput').value='0';state.processed=null;state.roi={x:Math.round(state.w*.08),y:Math.round(state.h*.35),w:Math.round(state.w*.84),h:Math.max(12,Math.round(state.h*.3))};state.loadId++;const base=`${state.fileName} · ${state.w} × ${state.h}px`;$('imageMeta').dataset.base=base;$('imageMeta').textContent=base+' · 正在背景校正…';drawImage();const workerPixels=state.raw.slice();backgroundWorker.postMessage({id:state.loadId,width:state.w,height:state.h,pixels:workerPixels.buffer},[workerPixels.buffer]);}
function loadTiffFile(file){$('imageMeta').textContent='正在本地解码 TIFF…';const reader=new FileReader();reader.onload=()=>requestAnimationFrame(()=>{try{const ifd=window.UTIF.decode(reader.result)[0];if(!ifd)throw new Error('未找到图像页');window.UTIF.decodeImage(reader.result,ifd);setImageFromRgba(window.UTIF.toRGBA8(ifd),ifd.width,ifd.height,file);}catch(err){console.error(err);$('imageMeta').textContent='读取 TIFF 失败：该 TIFF 编码暂不受支持或文件已损坏。';}});reader.onerror=()=>{$('imageMeta').textContent='读取 TIFF 失败：无法读取本地文件。';};reader.readAsArrayBuffer(file);}
function loadImageFile(file){if(!file)return;const isTiff=/\.(tif|tiff)$/i.test(file.name)||/tiff/i.test(file.type);if(isTiff){loadTiffFile(file);return;}if(!isImageFile(file)){$('imageMeta').textContent='读取失败：请拖入或选择 PNG、JPG、WebP、BMP、GIF 或 TIFF 图片。';return;}$('imageMeta').textContent='正在读取原图…';const img=new Image();img.onload=()=>requestAnimationFrame(()=>{try{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);setImageFromRgba(x.getImageData(0,0,c.width,c.height).data,c.width,c.height,file);}catch(err){console.error(err);$('imageMeta').textContent='读取失败：浏览器无法处理该图片。请使用 PNG、JPG 或 TIFF。';}});img.onerror=()=>{$('imageMeta').textContent='读取失败：当前浏览器不支持该文件格式。请使用 PNG、JPG 或 TIFF。';};img.src=URL.createObjectURL(file);}
$('fileInput').addEventListener('change',e=>{loadImageFile(e.target.files[0]);e.target.value='';});
['dragenter','dragover'].forEach(type=>imageCanvas.addEventListener(type,e=>{e.preventDefault();imageCanvas.classList.add('drag-active');}));['dragleave','drop'].forEach(type=>imageCanvas.addEventListener(type,e=>{e.preventDefault();imageCanvas.classList.remove('drag-active');}));imageCanvas.addEventListener('drop',e=>loadImageFile(e.dataTransfer.files[0]));
function isImageFile(file) {
  return file && (file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i.test(file.name));
}

document.addEventListener('paste', event => {
  const data = event.clipboardData;
  if (!data) return;
  let file = Array.from(data.files).find(isImageFile);
  if (!file) {
    for (const item of data.items) {
      if (item.kind !== 'file') continue;
      const candidate = item.getAsFile();
      if (isImageFile(candidate)) {
        file = candidate;
        break;
      }
    }
  }
  if (file) {
    event.preventDefault();
    loadImageFile(file);
  } else if (!event.target.closest?.('input, textarea, [contenteditable]')) {
    $('imageMeta').textContent = '未读到图片。请复制图片文件或截图后粘贴，也可拖入图片。';
  }
});
['originalBtn','processedBtn'].forEach(id=>$(id).addEventListener('click',()=>{state.view=id==='originalBtn'?'original':'processed';$('originalBtn').classList.toggle('active',state.view==='original');$('processedBtn').classList.toggle('active',state.view==='processed');drawImage()}));
function applyRotation(){if(!state.sourceRaw)return alert('请先上传图片。');const angle=Number($('angleInput').value);if(!Number.isFinite(angle)||angle<-180||angle>180)return alert('请输入 -180° 到 180° 之间的有效角度。');const rotated=rotateGray8(state.sourceRaw,state.sourceW,state.sourceH,angle);clearLoading();state.raw=rotated.pixels;state.w=rotated.width;state.h=rotated.height;state.rotation=angle;state.processed=null;state.roi=null;state.profile=null;state.dividers=null;state.centers=null;state.loadId++;const base=`${state.fileName} · ${state.w} × ${state.h}px · 旋转 ${angle}°`;$('imageMeta').dataset.base=base;$('imageMeta').textContent=base+' · 正在背景校正…';drawImage();drawPlot();$('plotStatus').textContent='图像已旋转，请重新框选 ROI 并分析';$('resultsBody').innerHTML='<tr><td colspan="3">旋转后请重新框选并分析</td></tr>';const workerPixels=state.raw.slice();backgroundWorker.postMessage({id:state.loadId,width:state.w,height:state.h,pixels:workerPixels.buffer},[workerPixels.buffer]);}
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
imageCanvas.addEventListener('pointermove',e=>{const raw=imagePoint(e),d=state.drag;if(!d){const h=state.roi&&roiHandleAt(raw,state.roi);imageCanvas.style.cursor=roiCursor(h);return;}const p={x:Math.max(0,Math.min(state.w,raw.x)),y:Math.max(0,Math.min(state.h,raw.y))};if(d.type==='new')state.roi={x:Math.min(d.start.x,p.x),y:Math.min(d.start.y,p.y),w:Math.abs(p.x-d.start.x),h:Math.abs(p.y-d.start.y)};if(d.type==='resize'){let left=d.roi.x,top=d.roi.y,right=d.roi.x+d.roi.w,bottom=d.roi.y+d.roi.h;if(d.handle.includes('w'))left=Math.max(0,Math.min(right-2,p.x));if(d.handle.includes('e'))right=Math.min(state.w,Math.max(left+2,p.x));if(d.handle.includes('n'))top=Math.max(0,Math.min(bottom-2,p.y));if(d.handle.includes('s'))bottom=Math.min(state.h,Math.max(top+2,p.y));state.roi={x:left,y:top,w:right-left,h:bottom-top};}drawImage();});
imageCanvas.addEventListener('pointerup',finishImageDrag);
imageCanvas.addEventListener('pointercancel',finishImageDrag);
imageCanvas.addEventListener('lostpointercapture',finishImageDrag);
$('analyzeBtn').addEventListener('click',analyze);plotCanvas.addEventListener('pointerdown',e=>{if(!state.dividers)return;const r=plotCanvas.getBoundingClientRect(),x=(e.clientX-r.left)*plotCanvas.width/r.width,d=plotDims(),idx=state.dividers.slice(1,-1).findIndex(v=>Math.abs(d.pad+v*(d.w-d.pad*2)/(state.profile.length-1)-x)<12);if(idx>=0)state.drag={type:'divider',idx:idx+1};});plotCanvas.addEventListener('pointermove',e=>{if(!state.drag||state.drag.type!=='divider')return;const r=plotCanvas.getBoundingClientRect(),x=(e.clientX-r.left)*plotCanvas.width/r.width,d=plotDims(),i=state.drag.idx,v=Math.round((x-d.pad)*(state.profile.length-1)/(d.w-d.pad*2));state.dividers[i]=Math.max(state.dividers[i-1]+1,Math.min(state.dividers[i+1]-1,v));drawPlot();renderResults()});plotCanvas.addEventListener('pointerup',()=>state.drag=null);
function values(){return resultData().map(x=>x.area.toFixed(3)).join('\n')}function copy(t,button){navigator.clipboard.writeText(t).then(()=>{const original=button.textContent;button.textContent='已复制';setTimeout(()=>button.textContent=original,1000)}).catch(()=>{})}$('copyValuesBtn').onclick=e=>copy(values(),e.currentTarget);$('copyTableBtn').onclick=e=>copy('Lane\tArea\n'+resultData().map((x,i)=>`${i+1}\t${x.area.toFixed(3)}`).join('\n'),e.currentTarget);$('csvBtn').onclick=()=>{const b=new Blob(['Lane,Area\n'+resultData().map((x,i)=>`${i+1},${x.area.toFixed(3)}`).join('\n')],{type:'text/csv'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='wb-peak-area.csv';a.click();};window.addEventListener('resize',()=>{drawImage();drawPlot()});drawPlot();
