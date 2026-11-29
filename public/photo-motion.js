// Small, local displacements follow the hand, forearm and shoulder of each
// photographic figure. Coordinates are fractions of the uncropped plate.
const gestures={
  garden:[[.538,.31,.075,.18,.010,.014,2.1],[.53,.64,.08,.18,-.012,.021,2.1],[.80,.275,.075,.12,-.013,.008,1.5]],
  school:[[.48,.69,.078,.12,.012,-.014,2.1],[.54,.49,.047,.095,-.003,.006,1.1],[.745,.73,.054,.06,.010,-.004,3.3]],
  home:[[.41,.74,.101,.094,-.003,-.030,3.5],[.31,.70,.102,.10,.002,-.013,3.5],[.42,.25,.097,.15,.002,.005,1.3]],
  'market-later':[[.32,.86,.10,.11,.015,-.014,1.8],[.45,.25,.085,.14,.006,.007,.9]],
  lane:[[.35,.53,.066,.09,.007,.009,1.3],[.48,.65,.062,.08,-.009,.014,1.9]]
};
export function createPhotoMotion(host,pins){
  const canvas=document.createElement('canvas');
  canvas.className='figure-motion';canvas.setAttribute('aria-hidden','true');canvas.hidden=true;
  pins.before(canvas);
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false});
  if(!gl)return {canvas,show(){},pause(){}};
  const program=gl.createProgram();
  function shader(type,source){
    const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);
    gl.attachShader(program,sh);gl.deleteShader(sh);
  }
  shader(gl.VERTEX_SHADER,'attribute vec2 p; varying vec2 uv; void main(){uv=vec2(.5+p.x*.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}');
  shader(gl.FRAGMENT_SHADER,`precision mediump float;
  varying vec2 uv;uniform sampler2D plate,walker;uniform float clock,walk;
  uniform vec4 joints[3];uniform vec2 shifts[3];
  void main(){vec2 q=uv;
    for(int i=0;i<3;i++){vec2 d=(uv-joints[i].xy)/joints[i].zw; q+=shifts[i]*exp(-dot(d,d)*2.);}
    vec3 colour=texture2D(plate,q).rgb;
    if(walk>.5){
      float t=mod(clock,18.);float f=clamp(t/11.,0.,1.);
      vec2 foot=mix(vec2(.566,.511),vec2(.98,.725),f);
      float h=mix(.115,.29,f);
      float shadow=exp(-dot((uv-foot)/vec2(h*.13,h*.018),(uv-foot)/vec2(h*.13,h*.018)));
      colour*=1.-.17*shadow*smoothstep(0.,.65,t)*(1.-smoothstep(10.3,11.,t));
      vec2 a=(uv-foot)/vec2(h*.375,h)+vec2(.5,1.);
      if(t<11. && min(a.x,a.y)>=0. && max(a.x,a.y)<1.){
        float frame=floor(fract(t*1.18)*24.);
        vec4 s=texture2D(walker,vec2((frame+a.x)/24.,a.y));
        colour=mix(colour,s.rgb,s.a*smoothstep(0.,.65,t)*(1.-smoothstep(10.3,11.,t)));
      }
    }gl_FragColor=vec4(colour,1.);}`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))return {canvas,show(){},pause(){}};
  gl.useProgram(program);
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  const loc=name=>gl.getUniformLocation(program,name);
  const time=loc('clock'),walking=loc('walk'),joint=loc('joints[0]'),shift=loc('shifts[0]');
  function unit(index,name){
    const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0+index);gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));gl.uniform1i(loc(name),index);
  }
  unit(0,'plate');unit(1,'walker');
  let spriteReady=false,id=null,paused=false,start=0,frame=0,last=-1;
  const sprite=new Image();
  sprite.onload=()=>{gl.activeTexture(gl.TEXTURE1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sprite);spriteReady=true;};
  function draw(now){
    cancelAnimationFrame(frame);canvas.hidden=paused||!gestures[id]||document.hidden||gl.isContextLost();
    if(canvas.hidden)return;
    const t=(now-start)/1000;
    if(now-last>=32 || last<0){
      const delta=new Float32Array(6);
      gestures[id].forEach((g,i)=>{const v=Math.sin(t*g[6]);delta[2*i]=v*g[4];delta[2*i+1]=v*g[5];});
      gl.uniform2fv(shift,delta);gl.uniform1f(time,t%18);gl.uniform1f(walking,id==='lane'&&spriteReady?1:0);
      gl.drawArrays(gl.TRIANGLES,0,3);last=now;
    }
    frame=requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange',()=>draw(performance.now()));
  return {canvas,pause(value){paused=value;draw(performance.now());},show(key,img){
    id=key;start=performance.now();last=-1;
    if(gestures[id]){
      if(id==='lane'&&!sprite.src)sprite.src='/assets/photo/lane-walk.webp';
      canvas.width=Math.min(1440,img.naturalWidth);canvas.height=Math.round(canvas.width*img.naturalHeight/img.naturalWidth);
      gl.viewport(0,0,canvas.width,canvas.height);gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
      const data=new Float32Array([0,0,1,1,0,0,1,1,0,0,1,1]);gestures[id].forEach((g,i)=>data.set(g.slice(0,4),4*i));
      gl.uniform4fv(joint,data);
    }
    draw(start);
  }};
}
