// Coordinates are integer pixels, origin top left. Bounds are half-open.
// Translate the whole sampling window. Never trim a background strip or
// change the common area to force an edge lane to return a number.
export function fitBox(q,w,h,gap,bg) {
  const margin=gap+bg;
  const x=Math.max(0,Math.min(w-q.w,q.x));
  const y=Math.max(margin,Math.min(h-margin-q.h,q.y));
  q.shift='';
  q.blocked=false;
  if(q.w>w||q.h+2*margin>h)return q;
  if(q.band && ((y>q.band.top||y+q.h<q.band.bottom) ||
                (x!==q.x && (x>q.band.left||x+q.w<q.band.right)))){
    q.blocked=true;
    return q;
  }
  if(x===q.x&&y===q.y)return q;
  const moves=[];
  if(x!==q.x)moves.push((x>q.x?'右':'左')+Math.abs(x-q.x));
  if(y!==q.y)moves.push((y>q.y?'下':'上')+Math.abs(y-q.y));
  q.shift='已自动移位（'+moves.join('、')+' px）';
  q.x=x;q.y=y;
  return q;
}

export function findBoxes(b,n,bright) {
  const {roi:r,raw,w,valid}=b;
  const sign=bright?1:-1;
  const profile=new Float64Array(r.w);
  const lanes=[];
  // Detect within evenly spaced search windows. Thresholds only locate boxes.
  for(let i=0;i<n;i++){
    const left=Math.round(i*r.w/n), right=Math.round((i+1)*r.w/n);
    const rows=new Float64Array(r.h);
    for(let y=0;y<r.h;y++){
      let count=0;
      for(let x=left;x<right;x++){
        const k=(r.y+y)*w+r.x+x;
        if(valid&&!valid[k])continue;
        profile[x]+=sign*raw[k]/r.h;
        rows[y]+=sign*raw[k]; count++;
      }
      rows[y]=count?rows[y]/count:NaN;
    }
    const segment=values=>{
      const sorted=Array.from(values).filter(Number.isFinite).sort((a,b)=>a-b);
      const base=sorted[Math.floor(sorted.length*.15)], peak=sorted.at(-1);
      if(!(peak>base))return {center:values.length/2,size:0};
      const level=base+.24*(peak-base);
      let a=values.indexOf(peak), z=a;
      while(a>0&&values[a-1]>level)a--;
      while(z+1<values.length&&values[z+1]>level)z++;
      return {center:(a+z+1)/2,size:z-a+1};
    };
    const v=segment(rows);
    const cols=new Float64Array(right-left);
    for(let y=Math.floor(v.center-v.size/2);y<Math.ceil(v.center+v.size/2);y++)
      for(let x=left;x<right;x++) {
        const k=(r.y+y)*w+r.x+x;
        if(!valid||valid[k])cols[x-left]+=sign*raw[k];
      }
    const u=segment(cols);
    lanes.push({left,right,cx:r.x+left+u.center,cy:r.y+v.center,size:v.size,span:u.size});
  }
  const width=Math.max(1,Math.floor(r.w/n*.90));
  const gap=r.h>=9?1:0, bg=Math.min(3,Math.max(1,Math.floor(r.h/8)));
  const minHeight=Math.max(1,...lanes.map(l=>l.size));
  const height=Math.min(r.h-2*(bg+gap),Math.max(1,...lanes.map(l=>Math.ceil(l.size*1.35))));
  const layout=(h,rows)=>lanes.map(l=>fitBox({
    x:r.x+Math.max(l.left,Math.min(l.right-width,Math.round(l.cx-r.x-width/2))),
    y:Math.round(l.cy-h/2),w:width,h,
    anchorY:l.cy,
    band:l.size?{top:l.cy-l.size/2,bottom:l.cy+l.size/2,
                 left:l.cx-l.span/2,right:l.cx+l.span/2}:null
  },w,b.h,gap,rows));
  // Prefer translation. If a band abuts the margin, reducing the box alone
  // cannot create background beyond that band. Keep a common sampling rule.
  let boxes=layout(height,bg), chosen=bg;
  const failures=qs=>qs.filter(q=>q.blocked).length;
  let missing=failures(boxes);
  for(let rows=bg;missing && rows>=1;rows--){
    const margin=gap+rows;
    const centered=Math.floor(2*Math.min(...lanes.map(l=>Math.min(l.cy,b.h-l.cy)-margin)));
    const h=Math.max(minHeight,Math.min(height,centered));
    if(h+2*margin>b.h)continue;
    const candidate=layout(h,rows);
    const count=failures(candidate);
    if(count<missing){
      boxes=candidate; chosen=rows; missing=count;
    }
  }
  const changes=[];
  if(boxes[0].h!==height)changes.push('框高 '+height+' → '+boxes[0].h+' px');
  if(chosen!==bg)changes.push('单侧背景 '+bg+' → '+chosen+' px');
  const adaptation=changes.length?'已统一调整'+changes.join('，')+'，请检查蓝区是否干净':'';
  return {boxes,profile,gap,bg:chosen,bright,adaptation};
}

export function measureBoxes(b) {
  const {raw,w,h,valid,boxes,gap,bg,bright}=b;
  if(!Number.isInteger(gap)||gap<0||!Number.isInteger(bg)||bg<1)throw Error('无效背景参数');
  return boxes.map(({x,y,w:width,h:height},i)=>{
    const top=y-gap-bg,bottom=y+height+gap;
    const fail=issue=>({net:null,issue});
    if(boxes[i].blocked)return fail('框或背景空间不足，继续测量会截断条带');
    if(![x,y,width,height].every(Number.isInteger)||width<1||height<1||
       x<0||x+width>w||top<0||bottom+bg>h)return fail('框或背景越界');
    if((i&&boxes[i-1].x+width>x)||(i+1<boxes.length&&x+width>boxes[i+1].x))
      return fail('泳道交叠或错序');
    const extreme=bright?2**b.bits-1:0;
    let limit=0;
    function sum(start,count,signal=false){
      let s=0;
      for(let row=start;row<start+count;row++){
        const end=row*w+x+width;
        for(let k=end-width;k<end;k++){
          if(valid&&!valid[k])return NaN;
          if(signal&&raw[k]===extreme)limit++;
          s+=raw[k];
        }
      }
      return s;
    }
    const upper=sum(top,bg), lower=sum(bottom,bg), total=sum(y,height,true);
    if(!Number.isFinite(upper+lower+total))return fail('覆盖旋转空白');
    const area=width*height, count=width*bg;
    const background=(upper+lower)/(2*count);
    const net=(bright?1:-1)*(total-(upper+lower)*height/(2*bg));
    return {net,background,mean:total/area,upper:upper/count,lower:lower/count,limit,
      issue:[boxes[i].shift,net<=0?'非正值':'',limit?'信号达端点':''].filter(Boolean).join('、')};
  });
}
