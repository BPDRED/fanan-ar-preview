// Inputs are local observations. An empty frame means idle, not a fault.
// Use tighter limits to re-enter. The approximate outline is optional even
// for a well tracked hand. Thresholds are provisional until device trials.
export function handGuard(){
 let last=null,good=0,bad=0,paused=false,edges=0
 function reset(){last=null;good=bad=edges=0}
 function assess({points,quality,now,width,height},age){
  if(!points?.length){reset();return {state:'idle',allow:false,mask:false}}
  const wrist=points[0],valid=points.length===21&&points.every(p=>Number.isFinite(p.x+p.y))
  const step=valid&&last&&now-last.now<250?
   Math.hypot((last.x-wrist.x)*width,(last.y-wrist.y)*height)/Math.min(width,height):0
  last=valid?{x:wrist.x,y:wrist.y,now}:null
  const reason=!valid||!quality?'incomplete':age>230?'late':step>.39?'jump':
   quality.visible<.76?'cropped':quality.clipped>.35||quality.light<.065||quality.light>.94?'lighting':''
  if(reason){
   good=edges=0
   if(++bad>=3)paused=true
   return {state:paused?'paused':'uncertain',reason,allow:false,mask:false}
  }
  bad=0
  const clean=age<175&&quality.visible>=.9&&quality.clipped<.18&&step<.22
  if(paused&&!clean)good=0
  else good++
  if(paused&&good>=4)paused=false
  // AR 06 replay peaks below .40. Require two strong adjacent observations
  // before revealing the hand. Keep the cut only with continuing support.
  const limit=edges>=2?.235:.285
  edges=clean&&quality.alignment>=limit?edges+1:0
  const allow=!paused&&good>=2
  return {state:paused?'paused':allow?'ready':'acquiring',allow,mask:allow&&edges>=2}
 }
 return {assess,reset}
}
