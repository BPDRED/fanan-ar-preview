import {handGuard} from './hand-guard.mjs?v=09'
// Normalized screen coordinates. Ratios use pixel distances so that the same
// thresholds work in portrait and landscape and at different distances.
export function handGestures(emit){
 let holding=false,previous=-Infinity,press=null,release=null,cursor=null
 let palm=null,cooldown=0,handVisible=false
 function lost(){
  if(holding)emit({type:'pinchend',cancelled:true,...cursor})
  if(handVisible)emit({type:'points',x:0,y:0,points:[]})
  holding=handVisible=false
  palm=cursor=press=release=null
 }
 function feed({points:p,now,width,height}){
  const elapsed=now-previous
  if(elapsed>340)lost()
  if(p.length!==21||p.some(v=>!Number.isFinite(v.x+v.y))){
   if(elapsed>(holding?235:palm?270:170))lost()
   return
  }
  const dist=(a,b)=>Math.hypot((p[a].x-p[b].x)*width,(p[a].y-p[b].y)*height)
  const span=dist(5,17),length=dist(0,9),scale=(span+length)*.5
  if(scale<.067*Math.min(width,height)||span<.23*length){if(elapsed>170)lost();return}
  previous=now;handVisible=true
  const center={x:(p[0].x+p[9].x)/2,y:(p[0].y+p[9].y)/2}
  const tip={x:(p[4].x+p[8].x)/2,y:(p[4].y+p[8].y)/2}
  const ratio=dist(4,8)/scale,depthGap=Math.abs((p[4].z||0)-(p[8].z||0))*width/scale
  const fingers=[8,12,16,20].filter(i=>dist(0,i)>1.12*dist(0,i-2))
  const open=fingers.length>=3&&(ratio>.52||depthGap>.55)
  // A V sign and a rolled fist produced false actions in the public replay.
  // A relaxed middle finger still counts when the index clearly leads it.
  const lead=dist(0,8)>1.16*dist(0,12)&&!fingers.includes(16)&&!fingers.includes(20)
  const pointing=!holding&&fingers.includes(8)&&(fingers.length===1||lead)&&ratio>.4
  const fist=!fingers.length&&dist(0,8)<1.28*scale&&dist(5,8)<dist(5,6)
  emit({type:'points',...center,points:p,pointing,open,now})
  if(holding&&fist){lost();return}
  if(holding&&(ratio>.59||open)){
   release??=now
   if(now-release>=45||ratio>.78){
    holding=false;const duration=release-press;release=press=null;cooldown=now+420
    emit({type:'pinchend',duration,...cursor})
    cursor=null
   }
   return
  }
  release=null
  // Permit a short, clear contact in a single frame at phone sampling rates.
  // Reject overlapping fingertips separated in depth, especially a side-on palm.
  const contact=!fist&&!open&&tip.x>=0&&tip.x<=1&&tip.y>=0&&tip.y<=1&&ratio<.40&&depthGap<.56
  if(holding||contact||(!fist&&press!==null&&ratio<.5&&now-press<190&&!open)){
   palm=null
   press??=now
   if(!holding&&now-press<55&&!(ratio<.28&&depthGap<.42&&Number.isFinite(elapsed)&&elapsed>=70))return
   if(cursor&&Math.hypot((tip.x-cursor.x)*width,(tip.y-cursor.y)*height)>2*scale){lost();return}
   const k=1-Math.exp(-elapsed/55)
   cursor=cursor?{x:cursor.x+(tip.x-cursor.x)*k,y:cursor.y+(tip.y-cursor.y)*k}:tip
   emit({type:holding?'pinchmove':'pinchstart',duration:now-press,...cursor})
   holding=true
   return
  }
  press=null
  if(!open||now<cooldown){palm=null;return}
  // A palm can approach from the side or shrink as the arm extends away
  // from the lens. Require motion across multiple frames in either case.
  if(!palm||now-palm.since>1200){
   palm={center,span,length,scale,since:now,count:1,last:center.x,travel:0,shrinking:0,prev:scale}
   return
  }
  const dx=(center.x-palm.center.x)*width,dy=(center.y-palm.center.y)*height
  palm.count++
  palm.travel+=Math.abs(center.x-palm.last)*width;palm.last=center.x
  if(scale<palm.prev*.97)palm.shrinking++
  palm.prev=scale
  // A wave keeps its size. A push wobbles sideways while it shrinks.
  if(palm.travel>.28*palm.scale&&Math.abs(dx)<palm.travel*.4&&(!palm.shrinking||scale>palm.scale*.97)){
   palm=null;return
  }
  if(palm.count<3||now-palm.since<160)return
  const sideways=Math.abs(dx)>.44*palm.scale&&Math.abs(dx)>.74*palm.travel&&Math.abs(dy)<.85*Math.abs(dx)
  // Fingers tilt as the arm extends, so width and length shrink unequally.
  const forward=palm.shrinking>=2&&Math.sqrt(span*length/(palm.span*palm.length))<.84&&span<palm.span*.93&&length<palm.length*.93&&
   Math.abs((span/length)/(palm.span/palm.length)-1)<.34&&Math.hypot(dx,dy)<.8*palm.scale
  // Start a new stroke when the hand reverses at the edge of the frame.
  if(sideways&&((center.x>.8&&dx>0)||(center.x<.2&&dx<0))){palm=null;return}
  if(sideways||forward){
   emit({type:forward?'push':'sweep',...center,dx:dx/width,start:palm.center,reach:scale/width})
   cooldown=now+930;palm=null
  }
 }
 return {feed,lost}
}

export async function createHands({emit,onError,onQuality}){
 if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined')
  throw new Error('This browser needs support for background graphics to use hand controls.')
 const worker=new Worker(new URL('./hands-worker.mjs?v=09',import.meta.url),{type:'module'})
 const gestures=handGestures(emit),guard=handGuard()
 let epoch=0,sentEpoch=0,sentAt=0
 function reset(){epoch++;clearTimeout(stale);gestures.lost();guard.reset()}
 let busy=false,closed=false,last=-Infinity,stale,timeout,recycle=null,sentOwned=false
 function close(){
  if(closed)return
  closed=true
  recycle=null
  clearTimeout(stale);clearTimeout(timeout)
  worker.terminate()
  gestures.lost()
 }
 function feed({data,width,height,now,owned=false}){
  if(busy||closed||!Number.isFinite(now)||now-last<60)return
  if(!data||data.byteLength!==width*height*4||!width||!height)return
  last=now;busy=true;sentEpoch=epoch;sentAt=performance.now()
  const direct=owned===true&&data instanceof Uint8ClampedArray&&data.buffer instanceof ArrayBuffer&&data.byteOffset===0&&data.byteLength===data.buffer.byteLength
  sentOwned=direct
  let pixels
  if(direct){
   pixels=data.buffer
  }else{
   // The tracking SDK reuses its CPU buffer immediately after each frame.
   const bytes=data.byteLength
   pixels=recycle&&recycle.byteLength===bytes?recycle:new ArrayBuffer(bytes)
   recycle=null
   new Uint8ClampedArray(pixels).set(data instanceof Uint8ClampedArray||data instanceof Uint8Array?data:new Uint8Array(data.buffer||data,data.byteOffset||0,bytes))
  }
  worker.postMessage({pixels,width,height,now},[pixels])
  timeout=setTimeout(()=>fail(new Error('Hand tracking stopped responding.')),3000)
 }
 function fail(error){
  if(closed)return
  close()
  onError?.(error)
 }
 return new Promise((resolve,reject)=>{
  let ready=false
  const failed=error=>{
   if(ready)fail(error)
   else{close();reject(error)}
  }
  timeout=setTimeout(()=>failed(new Error('Hand tracking took too long to load.')),45000)
  worker.onerror=e=>{e.preventDefault();failed(new Error(e.message||'Unable to start hand tracking.'))}
  worker.onmessageerror=()=>failed(new Error('Unable to process a hand frame.'))
  worker.onmessage=({data})=>{
   if(closed)return
   clearTimeout(timeout)
   if(data.error){failed(new Error(data.error));return}
   if(data.ready){ready=true;resolve({feed,close,reset});return}
   busy=false
   if(!sentOwned&&data.pixels instanceof ArrayBuffer&&data.pixels.byteLength)recycle=data.pixels
   clearTimeout(stale)
   if(epoch!==sentEpoch)return
   const age=performance.now()-sentAt,state=guard.assess(data,age)
   onQuality?.(state,age,data.quality,data.inferenceMs)
   if(!state.allow){gestures.lost();return}
   gestures.feed(data)
   stale=setTimeout(()=>{
    gestures.lost();guard.reset()
    onQuality?.({state:'idle',mask:false,allow:false})
   },Math.max(80,270-age))
  }
 })
}
