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
  if(elapsed>290)lost()
  if(p.length!==21||p.some(v=>!Number.isFinite(v.x+v.y))){
   if(elapsed>145)lost()
   return
  }
  const dist=(a,b)=>Math.hypot((a.x-b.x)*width,(a.y-b.y)*height)
  const span=dist(p[5],p[17]),length=dist(p[0],p[9])
  const scale=(span+length)*.5
  if(scale<.075*Math.min(width,height)||span<.36*length){lost();return}
  previous=now
  handVisible=true
  const center={x:(p[0].x+p[9].x)/2,y:(p[0].y+p[9].y)/2}
  emit({type:'points',...center,points:p})
  const tip={x:(p[4].x+p[8].x)/2,y:(p[4].y+p[8].y)/2}
  const ratio=dist(p[4],p[8])/scale
  if(holding&&ratio>.49){
   // Ignore the final finger separation motion, avoiding jumps on release.
   release??=now
   if(now-release>=50){
    holding=false;const duration=release-press;release=press=null;cooldown=now+450
    emit({type:'pinchend',duration,...cursor})
    cursor=null
   }
   return
  }
  release=null
  if(holding||ratio<.29){
   palm=null
   press??=now
   if(!holding&&now-press<85)return
   if(cursor&&dist(tip,cursor)>2*scale){lost();return}
   const k=1-Math.exp(-elapsed/55)
   cursor=cursor?{x:cursor.x+(tip.x-cursor.x)*k,y:cursor.y+(tip.y-cursor.y)*k}:tip
   emit({type:holding?'pinchmove':'pinchstart',duration:now-press,...cursor})
   holding=true
   return
  }
  press=null
  // Monocular push is an estimate. Require four extended fingers, a stable
  // pause, shrinking width AND height, and little lateral or angular motion.
  const open=ratio>.65&&[8,12,16,20].every(i=>dist(p[0],p[i])>1.15*dist(p[0],p[i-2]))
  if(!open||now<cooldown){palm=null;return}
  if(!palm||now-palm.since>950||dist(center,palm.center)>.54*palm.scale||
    Math.abs(span/length/(palm.span/palm.length)-1)>.22||
    (now-palm.since<155&&Math.abs(scale/palm.scale-1)>.09)){
   palm={center,span,length,scale,since:now}
   return
  }
  if(now-palm.since>=270&&span<palm.span*.78&&length<palm.length*.78){
   emit({type:'push',...center})
   cooldown=now+1100
   palm=null
  }
 }
 return {feed,lost}
}

export async function createHands({emit,onError}){
 if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined')
  throw new Error('This browser needs support for background graphics to use hand controls.')
 const worker=new Worker(new URL('./hands-worker.mjs?v=05',import.meta.url),{type:'module'})
 const gestures=handGestures(emit)
 let busy=false,closed=false,last=-Infinity,stale,timeout
 function close(){
  if(closed)return
  closed=true
  clearTimeout(stale);clearTimeout(timeout)
  worker.terminate()
  gestures.lost()
 }
 function feed({data,width,height,now}){
  if(busy||closed||!Number.isFinite(now)||now-last<60)return
  if(!data||data.byteLength!==width*height*4||!width||!height)return
  last=now;busy=true
  // The tracking SDK reuses its CPU buffer immediately after each frame.
  const pixels=new Uint8ClampedArray(data).buffer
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
   if(data.ready){ready=true;resolve({feed,close});return}
   busy=false
   clearTimeout(stale)
   gestures.feed(data)
   stale=setTimeout(gestures.lost,300)
  }
 })
}
