import {handSignal} from './hand-quality.mjs?v=07'
// This worker receives pixels from the active tracking camera. It never opens
// a second stream or sends camera images or landmarks across the network.
const visionBase='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0'
const model='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
const fail=err=>postMessage({error:String(err?.message || err)})
async function start(){
 const {FilesetResolver,HandLandmarker}=await import(visionBase+'/vision_bundle.mjs')
 const files=await FilesetResolver.forVisionTasks(visionBase+'/wasm',true)
 const detector=await HandLandmarker.createFromOptions(files,{
  baseOptions:{modelAssetPath:model,delegate:'CPU'},
  canvas:new OffscreenCanvas(1,1),runningMode:'VIDEO',numHands:1,
  minHandDetectionConfidence:.48,minHandPresenceConfidence:.45,minTrackingConfidence:.46
 })
 self.onmessage=({data:{pixels,width,height,now}})=>{
  try {
   const frame=new ImageData(new Uint8ClampedArray(pixels),width,height)
   const {landmarks}=detector.detectForVideo(frame,now)
   const points=(landmarks[0]||[]).map(({x,y,z})=>({x,y,z}))
   postMessage({points,width,height,now,quality:handSignal(points,frame)})
  }catch(error){fail(error)}
 }
 postMessage({ready:true})
}
start().catch(fail)
