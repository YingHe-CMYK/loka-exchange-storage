/* The chat owns timing; the Rive artboard owns the face shapes and keyframes. */
(() => {
 const assetRoot = new URL(".", document.currentScript.src);
 const idleDelay = 5500;
 const pose = {
  rest: {animation:"Rest", seconds:3.95, still:0},
  smile: {animation:"Smile", seconds:74/60, still:.38, next:"rest"},
  doze: {animation:"Fall asleep", seconds:35/60, still:.54, next:"sleep"},
  sleep: {animation:"Sleeping", seconds:2.2, still:.34},
  wake: {animation:"Wake", seconds:.40, still:.39, next:"rest"},
  focus: {animation:"Focus", seconds:67/60, still:.39, next:"rest"}
 };

 window.createTwinChatFace = function(canvas, orb, stage, chat, repaint) {
  let runtime, renderer, artboard, gazeNode, timelines;
  let loading = false;
  let state = "rest", stateSince = performance.now(), lastAction = stateSince;
  let lastTone, lastToneStart, lastFrame, timer;
  let targetX = 0, targetY = 0, gazeX = 0, gazeY = 0;

  async function load() {
   try {
    const [{default:start}, response] = await Promise.all([
     import(new URL("runtime/canvas_advanced.mjs", assetRoot)),
     fetch(new URL("chat-face.riv", assetRoot))
    ]);
    if(!response.ok)throw Error("The Twin face asset could not load.");
    runtime = await start({locateFile:(file)=>new URL(
     file.includes("fallback") ? "runtime/rive_fallback.wasm" : "runtime/rive.wasm", assetRoot
    ).href});
    const file = await runtime.load(new Uint8Array(await response.arrayBuffer()), undefined, false);
    artboard = file.defaultArtboard();
    gazeNode = artboard.node("Gaze");
    timelines = Object.fromEntries(Object.values(pose).map(({animation})=>[
     animation, new runtime.LinearAnimationInstance(artboard.animationByName(animation), artboard)
    ]));
    renderer = runtime.makeRenderer(canvas);
    repaint();
   } catch {
    canvas.dataset.renderer = "unavailable";
   }
  }

  function enter(next, now) {
   state = next;
   stateSince = now;
  }

  function userActed() {
   if(!orb.getClientRects().length || document.hidden)return;
   const now = performance.now();
   lastAction = now;
   if(state === "sleep" || state === "doze")enter("wake", now);
   repaint();
  }

  for(const type of ["pointerdown", "keydown", "focusin", "wheel", "input"]){
   chat.addEventListener(type,userActed,{passive:true,capture:true});
  }

  chat.addEventListener("pointermove",event=>{
   if(event.movementX || event.movementY)userActed();
  },{passive:true});
  stage.addEventListener("pointermove",event=>{
   const rect = orb.getBoundingClientRect();
   const clamp = value=>Math.max(-1,Math.min(1,value));
   targetX = clamp((event.clientX - rect.left) / rect.width * 2 - 1);
   targetY = clamp((event.clientY - rect.top) / rect.height * 2 - 1);
  },{passive:true});
  stage.addEventListener("pointerleave",()=>{
   targetX = 0;
   targetY = 0;
  });
  document.addEventListener("visibilitychange",()=>{
   if(!document.hidden && orb.getClientRects().length)userActed();
  });

  function render(time, tone, toneStart, reduced, size) {
   if(!loading){
    loading = true;
    load();
   }
   if(!renderer)return false;

   if(tone !== lastTone || toneStart !== lastToneStart){
    lastTone = tone;
    lastToneStart = toneStart;
    lastAction = time;
    if(tone === "reply")enter("smile", time);
    else if(tone === "revised")enter("focus",time);
    else if(state === "sleep" || state === "doze")enter("wake",time);
    else if(state !== "wake")enter("rest",time);
   }
   let current = pose[state];
   if(current.next && time - stateSince >= current.seconds * 1000){
    enter(current.next,time);
    current = pose[state];
   }
   if(state === "rest" && tone === "idle" && time - lastAction >= idleDelay){
    enter(reduced ? "sleep" : "doze",time);
    current = pose[state];
   }

   if(timer){
    clearTimeout(timer);
    timer = undefined;
   }
   if(reduced){
    const remaining = current.next ? stateSince + current.seconds*1000 - time :
     state === "rest" && tone === "idle" ? lastAction + idleDelay - time : null;
    if(remaining !== null)timer = setTimeout(repaint,Math.max(16,remaining));
   }

   const dt = lastFrame === undefined ? .016 : Math.min(.05,(time-lastFrame)/1000);
   lastFrame = time;
   const ease = reduced ? 1 : 1-Math.exp(-dt*12);
   const canLook = state === "rest" && !reduced;
   gazeX += ((canLook ? targetX : 0)-gazeX)*ease;
   gazeY += ((canLook ? targetY : 0)-gazeY)*ease;
   gazeNode.x = 76 + gazeX*20;
   gazeNode.y = 82 + gazeY*12;
   gazeNode.rotation = gazeX*.17;

   const timeline = timelines[current.animation];
   timeline.time = reduced ? current.still : ((time-stateSince)/1000)%current.seconds;
   timeline.apply(1);
   artboard.advance(dt);

   if(canvas.width !== size || canvas.height !== size){
    canvas.width = size;
    canvas.height = size;
   }
   renderer.beginFrame();
   renderer.save();
   renderer.align(runtime.Fit.contain,runtime.Alignment.center,
    {minX:0,minY:0,maxX:size,maxY:size},artboard.bounds);
   artboard.draw(renderer);
   renderer.restore();
   runtime.resolveAnimationFrame();

   if(canvas.dataset.renderer !== "rive")canvas.dataset.renderer = "rive";
   if(canvas.dataset.expression !== state)canvas.dataset.expression = state;
   return true;
  }

  return {render};
 };
})();
