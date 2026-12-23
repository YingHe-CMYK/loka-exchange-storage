/* The optical body of the chat avatar. Rive draws its face on the upper canvas. */
(() => {
 const vertexSource = `
  attribute vec2 position;
  varying vec2 uv;
  void main(){
   uv = position * .5 + .5;
   gl_Position = vec4(position, 0., 1.);
  }
 `;
 const fragmentSource = `
  precision mediump float;
  varying vec2 uv;
  uniform float flowTime;
  uniform float radius;
  uniform float emphasis;
  uniform float focus;

  float ribbon(float distance, float width){
   float offset = distance/width;
   return exp(-offset*offset);
  }

  void main(){
   vec2 p = (uv - vec2(.484, .496)) / radius;
   float r = length(p);
   if(r > 1.04){gl_FragColor = vec4(0.);return;}
   float z = sqrt(max(0., 1. - dot(p,p)));
   vec3 n = vec3(p,z);
   vec3 pearl = vec3(.987,.973,1.);
   vec3 amethyst = vec3(.541,.313,.80);
   vec3 iris = vec3(.151,.146,.42);
   vec3 sapphire = vec3(.274,.486,.831);
   vec3 arctic = vec3(.638,.851,.986);
   vec3 blush = vec3(.962,.724,.903);

   // Projection onto the sphere gives the interior folds more depth at the rim.
   float t = flowTime;
   float turn = .10 + .32*sin(t*.39);
   mat2 rotation = mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
   vec2 q = rotation * p;
   q.x += .082*z*sin(t*.55);
   float fold = q.y - .35*sin(q.x*2.8 - t*.37) + .13*q.x + .16*z;
   float lowerLens = smoothstep(-.018,.225,-fold);
   float core = pow(z,2.5);
   vec3 color = mix(vec3(.59,.54,.818),pearl,.56+.42*core);
   vec3 lower = mix(sapphire,iris,smoothstep(.42,1.0,r)*.74);
   color = mix(color,lower,lowerLens*.83);
   color = mix(color,arctic,ribbon(fold+.33,.22)*lowerLens*.45);

   // A second curved pane carries the sharper boundary and a faint warm tint.
   float pane = length((q-vec2(-.07,.13))*vec2(.86,1.05))
    -.735 + .065*sin(q.x*3.7 + q.y*3.0 - t*.48);
   float glassPane = 1.-smoothstep(-.018,.025,pane);
   float facePlane = smoothstep(-.17,.075,fold)*glassPane;
   color = mix(color,pearl,facePlane*(.63+.28*core));
   float warmEdge = ribbon(pane+.09,.203)*smoothstep(-.20,.84,q.y-q.x*.36);
   color = mix(color,blush,warmEdge*.68);
   color = mix(color,amethyst,ribbon(pane-.03,.051)*smoothstep(-.37,.96,q.y-q.x)*.59);

   float foldLight = ribbon(fold+.014,.025)*glassPane;
   float foldShade = ribbon(fold+.076,.043)*glassPane;
   color = mix(color,iris,foldShade*.25*smoothstep(-.66,.75,q.x));
   color = mix(color,pearl,foldLight*(.39+.43*smoothstep(-.5,.75,q.x)));

   // Thick glass: a blue return under the lower rim and a narrow clear lip.
   vec2 direction = normalize(p+vec2(.001));
   float upperArc = max(0.,dot(direction,normalize(vec2(-.47,.88))));
   float lowerArc = max(0.,dot(direction,normalize(vec2(.32,-.95))));
   float rim = smoothstep(.76,1.,r);
   vec3 rimTint = mix(iris,amethyst,smoothstep(-.40,.96,p.y-p.x*.46));
   color = mix(color,rimTint,rim*.92);
   float transmitted = ribbon(r-.862,.079)*pow(lowerArc,2.2);
   color = mix(color,arctic,transmitted*.90);
   float lip = ribbon(r-.943,.024);
   color = mix(color,vec3(.849,.849,1.),lip*(.39+.49*upperArc));
   color = mix(color,pearl,ribbon(r-.967,.012)*pow(upperArc,5.)*.86);
   float violetBounce = ribbon(r-.947,.026)*pow(max(0.,-direction.x),5.);
   color = mix(color,vec3(.788,.674,1.),violetBounce*.68);

   // Pull the surface glints off-center so curvature reads on a white page.
   float glint = max(0.,dot(n,normalize(vec3(-.56,.55,.62))));
   color = mix(color,pearl,pow(glint,16.)*.40+pow(glint,72.)*.46);
   float underlight = max(0.,dot(n,normalize(vec3(.44,-.72,.53))));
   color = mix(color,arctic,pow(underlight,25.)*.45);
   color = mix(color,vec3(.64,.331,.75),focus*rim*.23);
   color = mix(color,vec3(1.,.914,.988),emphasis*facePlane*.15);
   float edgeFade = 1.-smoothstep(.992,1.009,r);
   float opacity = (.89+.11*smoothstep(.23,.91,r))*edgeFade;
   gl_FragColor = vec4(color, opacity);
  }
 `;

 function createSurface(){
  const surface = document.createElement("canvas");
  const gl = surface.getContext("webgl", {
   alpha:true,premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true
  });
  if(!gl)return null;

  function shader(kind, source){
   const stage = gl.createShader(kind);
   gl.shaderSource(stage,source);
   gl.compileShader(stage);
   if(gl.getShaderParameter(stage,gl.COMPILE_STATUS))return stage;
   gl.deleteShader(stage);
   return null;
  }

  const vertex = shader(gl.VERTEX_SHADER,vertexSource);
  const fragment = shader(gl.FRAGMENT_SHADER,fragmentSource);
  if(!vertex||!fragment)return null;
  const program = gl.createProgram();
  gl.attachShader(program,vertex);
  gl.attachShader(program,fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;

  const positions = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,positions);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.useProgram(program);
  const position = gl.getAttribLocation(program,"position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const uniforms = Object.fromEntries(
   ["flowTime","radius","emphasis","focus"].map(name=>[name,gl.getUniformLocation(program,name)])
  );

  return {
   draw(context,size,time,radius,emphasis,focus){
    if(gl.isContextLost())return false;
    const resolution = Math.min(size,380);
    if(surface.width!==resolution||surface.height!==resolution){
     surface.width=resolution;
     surface.height=resolution;
     gl.viewport(0,0,resolution,resolution);
    }
    gl.uniform1f(uniforms.flowTime,time);
    gl.uniform1f(uniforms.radius,radius/64);
    gl.uniform1f(uniforms.emphasis,emphasis);
    gl.uniform1f(uniforms.focus,focus);
    gl.drawArrays(gl.TRIANGLES,0,3);
    context.drawImage(surface,0,0,64,64);
    return true;
   }
  };
 }

 function drawFallback(context,radius,flow){
  const x = 31,y = 32.25;
  const light = Math.sin(flow*.45);
  const body = context.createRadialGradient(x-7,y-8,1,x,y,radius);
  body.addColorStop(0,"#fff5fb");
  body.addColorStop(.38,"#f0eafd");
  body.addColorStop(.70,"#a19ade");
  body.addColorStop(.90,"#4a418f");
  body.addColorStop(.96,"#b1a2ee");
  body.addColorStop(1,"#463375");
  context.fillStyle = body;
  context.beginPath();
  context.arc(x,y,radius,0,Math.PI*2);
  context.fill();
  context.save();
  context.clip();
  const layer = context.createRadialGradient(x+9+light*5,y+11,1,x+8,y+10,radius);
  layer.addColorStop(0,"#467bc9ec");
  layer.addColorStop(.60,"#94ccfbb7");
  layer.addColorStop(1,"#bca0ef00");
  context.fillStyle = layer;
  context.beginPath();
  context.ellipse(x+8,y+4,radius*.93,radius*.39,-.46+light*.32,0,Math.PI*2);
  context.fill();
  context.restore();
 }

 function drawPulse(context,radius,strength){
  const angles = [-2.86,-2.41,-1.83,-.48,.13,.68,1.01,2.6];
  context.lineCap = "round";
  for(const [index,angle] of angles.entries()){
   const start = radius + 1.6 + strength*(.7+(index%3)*.42);
   const end = start + strength*(1.35+(index%4)*.52);
   const dx = Math.cos(angle),dy = Math.sin(angle);
   context.strokeStyle = "rgba(123,91,187,"+strength*.56+")";
   context.lineWidth = index%3===0?.83:.56;
   context.beginPath();
   context.moveTo(31+dx*start,32.25+dy*start);
   context.lineTo(31+dx*end,32.25+dy*end);
   context.stroke();
  }
 }

 window.createTwinChatOrb = function(){
  const surface = createSurface();
  let flow = 1.45,lastFrame;
  return function paint(context,size,time,mode,modeStarted,reduced){
   const dt = lastFrame===undefined ? 0 : Math.min((time-lastFrame)/1000,.05);
   lastFrame = time;
   if(!reduced)flow += dt*(mode==="reading"?1.18:mode==="typing"?.76:.58);
   const age = Math.max(0,time-modeStarted)/1000;
   const reply = mode==="reply"&&!reduced ? Math.sin(Math.PI*Math.min(1,age/.83)) : 0;
   const pulse = mode==="revised"&&!reduced ? Math.sin(Math.PI*Math.min(1,age/.68))**2 : 0;
   const radius = 24.65+reply*.54+pulse*.40;
   const rendered = surface?.draw(context,size,flow,radius,reply,pulse);
   if(!rendered)drawFallback(context,radius,flow);
   if(pulse>.05)drawPulse(context,radius,pulse);
   return rendered ? "webgl" : "canvas";
  };
 };
})();
