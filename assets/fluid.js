/* Night Owl: real-time liquid light.
   A small GPU fluid solver (advect, swirl, project) with a silk-like finish.
   All positions are in screen pixels. Speeds are in screen heights per second. */
(() => {
"use strict";

const LEVELS = [            // quality steps, best first
  { sim: 144, dye: 900, iter: 18, px: 1.5 },
  { sim: 120, dye: 640, iter: 14, px: 1.0 },
  { sim: 96,  dye: 448, iter: 10, px: 0.8 },
  { sim: 72,  dye: 320, iter: 8,  px: 0.6 },
  { sim: 48,  dye: 200, iter: 6,  px: 0.45 }
];

const VERT = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv; out vec4 o;
`;

const FRAG = {
  advect: `uniform sampler2D vel, src; uniform float dt, fade, aspect, cap;
    void main(){
      vec2 v = texture(vel, uv).xy;
      vec4 c = texture(src, uv - dt * v * vec2(1./aspect, 1.));
      o = clamp(c / (1. + fade*dt), -cap, cap);
    }`,
  // Brush. mode 0: stroke from a to b. mode 1: push out (or pull in) around b, with a little spin.
  splat: `uniform vec2 a, b; uniform float aspect, r, mode, spin; uniform vec3 val;
    void main(){
      vec2 q = vec2(uv.x*aspect, uv.y);
      if(mode < .5){
        vec2 ab = b-a; float t = clamp(dot(q-a,ab)/max(dot(ab,ab),1e-8),0.,1.);
        vec2 d = q-(a+ab*t);
        o = vec4(val*exp(-dot(d,d)/(r*r)),1.);
      } else {
        vec2 d = (q-b)/r; float f = exp(-dot(d,d));
        o = vec4((d*val.x + vec2(-d.y,d.x)*spin)*f,0.,1.);
      }
    }`,
  ring: `uniform vec2 b; uniform float aspect, r, w, power;
    void main(){
      vec2 d = vec2(uv.x*aspect, uv.y)-b; float l = length(d)+1e-5; float e = (l-r)/w;
      o = vec4(d/l*exp(-e*e)*power,0.,1.);
    }`,
  curl: `uniform sampler2D vel; uniform vec2 px;
    void main(){
      float L=texture(vel,uv-vec2(px.x,0.)).y, R=texture(vel,uv+vec2(px.x,0.)).y;
      float B=texture(vel,uv-vec2(0.,px.y)).x, T=texture(vel,uv+vec2(0.,px.y)).x;
      o = vec4(.5*(R-L-T+B),0.,0.,1.);
    }`,
  swirl: `uniform sampler2D vel, crl; uniform vec2 px; uniform float amt, dt;
    void main(){
      float L=texture(crl,uv-vec2(px.x,0.)).x, R=texture(crl,uv+vec2(px.x,0.)).x;
      float B=texture(crl,uv-vec2(0.,px.y)).x, T=texture(crl,uv+vec2(0.,px.y)).x, C=texture(crl,uv).x;
      vec2 f = vec2(abs(T)-abs(B), abs(L)-abs(R)); f /= length(f)+1e-4;
      o = vec4(texture(vel,uv).xy + f*C*amt*dt, 0., 1.);
    }`,
  div: `uniform sampler2D vel; uniform vec2 px;
    void main(){
      vec2 C=texture(vel,uv).xy;
      float L=texture(vel,uv-vec2(px.x,0.)).x, R=texture(vel,uv+vec2(px.x,0.)).x;
      float B=texture(vel,uv-vec2(0.,px.y)).y, T=texture(vel,uv+vec2(0.,px.y)).y;
      if(uv.x<px.x) L=-C.x; if(uv.x>1.-px.x) R=-C.x;
      if(uv.y<px.y) B=-C.y; if(uv.y>1.-px.y) T=-C.y;
      o = vec4(.5*(R-L+T-B),0.,0.,1.);
    }`,
  press: `uniform sampler2D prs, dvg; uniform vec2 px;
    void main(){
      float s = texture(prs,uv-vec2(px.x,0.)).x+texture(prs,uv+vec2(px.x,0.)).x
              + texture(prs,uv-vec2(0.,px.y)).x+texture(prs,uv+vec2(0.,px.y)).x;
      o = vec4((s-texture(dvg,uv).x)*.25,0.,0.,1.);
    }`,
  grad: `uniform sampler2D prs, vel; uniform vec2 px;
    void main(){
      vec2 g = .5*vec2(texture(prs,uv+vec2(px.x,0.)).x-texture(prs,uv-vec2(px.x,0.)).x,
                       texture(prs,uv+vec2(0.,px.y)).x-texture(prs,uv-vec2(0.,px.y)).x);
      o = vec4(texture(vel,uv).xy-g,0.,1.);
    }`,
  copy: `uniform sampler2D src; uniform float k; void main(){ o = texture(src,uv)*k; }`,
  show: `uniform sampler2D dye; uniform vec2 px; uniform vec3 top, low; uniform vec4 veil;
    uniform vec4 rip[4]; uniform float aspect, day, time, glow;
    float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float lum(vec3 c){ return dot(c,vec3(.3,.5,.2)); }
    void main(){
      vec2 u = uv, bend = vec2(0.);
      for(int i=0;i<4;i++){
        if(rip[i].w<=0.) continue;
        vec2 d = vec2((uv.x-rip[i].x)*aspect, uv.y-rip[i].y); float l = length(d)+1e-4;
        float e = (l-rip[i].z)/.045;
        bend += d/l*sin(e*2.4)*exp(-e*e)*rip[i].w;
      }
      u += bend*vec2(1./aspect,1.)*.035;
      vec3 c = texture(dye,u).rgb;
      vec2 w = px*9.;
      vec3 l=texture(dye,u-vec2(w.x,0.)).rgb, r=texture(dye,u+vec2(w.x,0.)).rgb;
      vec3 b=texture(dye,u-vec2(0.,w.y)).rgb, t=texture(dye,u+vec2(0.,w.y)).rgb;
      vec3 soft = (l+r+b+t)*.25;
      vec2 s = px*4.;
      float gx = lum(texture(dye,u+vec2(s.x,0.)).rgb)-lum(texture(dye,u-vec2(s.x,0.)).rgb);
      float gy = lum(texture(dye,u+vec2(0.,s.y)).rgb)-lum(texture(dye,u-vec2(0.,s.y)).rgb);
      vec3 n = normalize(vec3(-gx,-gy,mix(.34,.75,day))+vec3(bend*.35,0.));
      float dif = dot(n,normalize(vec3(-.45,.65,.75)));
      float spec = pow(max(dot(n,normalize(vec3(-.3,.5,1.))),0.),26.);

      vec3 m = c*.72+soft*.5; float a = max(m.r,max(m.g,m.b));
      vec3 hue = pow(m/(a+1e-4), vec3(1.45));                    // keep mixed colours rich
      float amt = 1.-exp(-a*1.15*glow);
      // Quieter light behind the words, so they stay readable
      vec2 q = (vec2(uv.x,uv.y)-veil.xy)/veil.zw; float v = 1.-.72*exp(-dot(q,q)*dot(q,q));
      amt *= v;
      vec3 sky = mix(low,top,smoothstep(0.,1.,uv.y));
      vec3 lit = hue*(.62+.5*dif);
      lit = mix(lit, vec3(1.), smoothstep(.75,1.,amt)*.35);            // hot core
      vec3 pastel = mix(hue,vec3(1.),.34)*(.72+.38*dif);
      vec3 col = mix(sky, mix(lit,pastel,day), amt*mix(.95,.72,day));
      col += (spec-.35)*amt*mix(.3,.1,day)*step(.35,spec);
      col += bend.x*.05;
      // stars
      vec2 g = vec2(uv.x*aspect,uv.y)*26.; vec2 id=floor(g); float k=h21(id);
      vec2 at = vec2(h21(id+7.),h21(id+13.))*.7+.15;
      float st = step(.86,k)*smoothstep(.07,.0,length(fract(g)-at))*(.55+.45*sin(time*.7+k*90.));
      col += st*(1.-day)*(1.-amt)*.75*v;
      col += (h21(gl_FragCoord.xy+fract(time))-.5)/180.;
      o = vec4(col,1.);
    }`
};

class Fluid {
  constructor(canvas, cfg){
    this.canvas = canvas; this.cfg = cfg; this.ok = false;
    this.ripples = []; this.time = 0;
    this.sky = { top:[.04,.06,.15], low:[.1,.08,.3], day:0 };
    this.veil = [0.5,0.6,0.4,0.2];
    this.level = cfg.quality === "auto" ? (Math.min(innerWidth, innerHeight) < 600 ? 1 : 0) : Math.max(0, Math.min(LEVELS.length-1, cfg.quality|0));
    this.slow = 0; this.avg = 16; this.warm = 0;
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.ok = false; document.documentElement.classList.add("no-fluid"); });
    canvas.addEventListener("webglcontextrestored", () => this.start());
    this.start();
  }

  start(){
    try { this.ok = this.init(); } catch (e) { console.warn("Liquid light is off:", e.message); this.ok = false; }
    document.documentElement.classList.toggle("no-fluid", !this.ok);
  }

  init(){
    const gl = this.gl = this.canvas.getContext("webgl2", { alpha:false, antialias:false, depth:false, stencil:false, powerPreference:"high-performance" });
    if(!gl) return false;
    gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
    this.tex = {
      rgba:[gl.RGBA16F, gl.RGBA],
      rg: this.canDraw(gl.RG16F, gl.RG) ? [gl.RG16F, gl.RG] : [gl.RGBA16F, gl.RGBA],
      r:  this.canDraw(gl.R16F, gl.RED) ? [gl.R16F, gl.RED] : [gl.RGBA16F, gl.RGBA]
    };
    if(!this.canDraw(gl.RGBA16F, gl.RGBA)) return false;
    const vs = this.shader(gl.VERTEX_SHADER, VERT);
    this.prog = {};
    for(const name in FRAG){
      const p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, this.shader(gl.FRAGMENT_SHADER, HEAD + FRAG[name]));
      gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p);
      if(!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ": " + gl.getProgramInfoLog(p));
      const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for(let i=0;i<n;i++){ const key = gl.getActiveUniform(p,i).name; u[key.replace("[0]","")] = gl.getUniformLocation(p,key); }
      this.prog[name] = { p, u };
    }
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.vel = this.dye = this.prs = this.dvg = this.crl = null;
    this.resize(true);
    return true;
  }

  shader(type, src){
    const gl = this.gl, s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if(!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  canDraw(internal, format){
    const t = this.target(4, 4, [internal, format]); const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.f);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; this.free(t); return ok;
  }
  target(w, h, [internal, format]){
    const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,k,v);
    gl.texImage2D(gl.TEXTURE_2D,0,internal,w,h,0,format,gl.HALF_FLOAT,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
    gl.viewport(0,0,w,h); gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, f, w, h };
  }
  free(t){ this.gl.deleteTexture(t.t); this.gl.deleteFramebuffer(t.f); }

  // Rebuild buffers. The picture is carried over, so quality changes are not visible jumps.
  resize(force){
    if(!this.gl || this.gl.isContextLost()) return;
    const q = LEVELS[this.level], W = this.canvas.clientWidth || innerWidth, H = this.canvas.clientHeight || innerHeight;
    const s = Math.min(devicePixelRatio || 1, q.px), cw = Math.round(W*s), ch = Math.round(H*s);
    if(!force && this.canvas.width === cw && this.canvas.height === ch) return;
    this.canvas.width = cw; this.canvas.height = ch; this.W = W; this.H = H; this.aspect = W/H;
    const dims = n => W > H ? [Math.round(n*W/H), n] : [n, Math.round(n*H/W)];
    const cap = n => { let [w,h] = dims(n); const m = Math.max(w,h), lim = n*2.2; if(m > lim){ w = Math.round(w*lim/m); h = Math.round(h*lim/m); } return [w,h]; };
    const [sw,sh] = cap(q.sim), [dw,dh] = cap(q.dye);
    const pair = (old, w, h, fmt) => {
      const n = { a:this.target(w,h,fmt), b:this.target(w,h,fmt) };
      if(old){ this.use("copy"); this.bind("src",old.a,0); this.set("k",1); this.draw(n.a); this.free(old.a); this.free(old.b); }
      return n;
    };
    this.vel = pair(this.vel, sw, sh, this.tex.rg);
    this.dye = pair(this.dye, dw, dh, this.tex.rgba);
    this.prs = pair(this.prs, sw, sh, this.tex.r);
    if(this.dvg){ this.free(this.dvg); this.free(this.crl); }
    this.dvg = this.target(sw,sh,this.tex.r); this.crl = this.target(sw,sh,this.tex.r);
  }

  use(name){ this.cur = this.prog[name]; this.gl.useProgram(this.cur.p); }
  bind(name, t, unit){ const gl = this.gl; gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D,t.t); gl.uniform1i(this.cur.u[name],unit); }
  set(name, ...v){ this.gl["uniform"+v.length+"f"](this.cur.u[name], ...v); }
  draw(t, blend){
    const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null);
    gl.viewport(0,0,t ? t.w : this.canvas.width, t ? t.h : this.canvas.height);
    if(blend) gl.enable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(blend) gl.disable(gl.BLEND);
  }
  flip(p){ const t = p.a; p.a = p.b; p.b = t; }
  at(x, y){ return [x/this.H, 1-y/this.H]; }

  /* ---- what the page can do to the liquid ---- */
  // A stroke from (x0,y0) to (x1,y1): pushes with (vx,vy) and leaves colour behind.
  stroke(x0,y0,x1,y1,vx,vy,color,amount,size = 1){
    if(!this.ok) return;
    const a = this.at(x0,y0), b = this.at(x1,y1), r = .055*this.cfg.brush*size*Math.min(1,Math.max(.6,this.aspect));
    this.use("splat"); this.set("aspect",this.aspect); this.set("a",...a); this.set("b",...b); this.set("mode",0);
    if(vx || vy){ this.set("r",r); this.set("val",vx,-vy,0); this.draw(this.vel.a,true); }
    if(amount){ this.set("r",r*.8); this.set("val",color[0]*amount,color[1]*amount,color[2]*amount); this.draw(this.dye.a,true); }
  }
  // Positive power pushes out, negative pulls in.
  pull(x,y,power,spin,size){
    if(!this.ok) return;
    const b = this.at(x,y); this.use("splat"); this.set("aspect",this.aspect); this.set("a",...b); this.set("b",...b);
    this.set("mode",1); this.set("r",size*Math.min(1,Math.max(.6,this.aspect))); this.set("spin",spin); this.set("val",power,0,0); this.draw(this.vel.a,true);
  }
  ripple(x,y,power){
    if(!this.ok) return;
    const b = this.at(x,y); if(this.ripples.length > 3) this.ripples.shift();
    this.ripples.push({ x:b[0], y:b[1], age:0, power });
  }

  step(dt){
    if(!this.ok) return;
    const c = this.cfg, v = this.vel, px = [1/v.a.w, 1/v.a.h];
    this.time += dt;
    for(const r of this.ripples){
      r.age += dt;
      this.use("ring"); this.set("b",r.x,r.y); this.set("aspect",this.aspect); this.set("r",r.age*.62); this.set("w",.05);
      this.set("power",r.power*.16*Math.exp(-r.age*3.2)); this.draw(v.a,true);
    }
    this.ripples = this.ripples.filter(r => r.age < 1.5);

    this.use("curl"); this.set("px",...px); this.bind("vel",v.a,0); this.draw(this.crl);
    this.use("swirl"); this.set("px",...px); this.set("amt",c.swirl); this.set("dt",dt); this.bind("vel",v.a,0); this.bind("crl",this.crl,1); this.draw(v.b); this.flip(v);
    this.use("div"); this.set("px",...px); this.bind("vel",v.a,0); this.draw(this.dvg);
    this.use("copy"); this.set("k",.8); this.bind("src",this.prs.a,0); this.draw(this.prs.b); this.flip(this.prs);
    this.use("press"); this.set("px",...px); this.bind("dvg",this.dvg,1);
    for(let i=0;i<LEVELS[this.level].iter;i++){ this.bind("prs",this.prs.a,0); this.draw(this.prs.b); this.flip(this.prs); }
    this.use("grad"); this.set("px",...px); this.bind("prs",this.prs.a,0); this.bind("vel",v.a,1); this.draw(v.b); this.flip(v);

    this.use("advect"); this.set("dt",dt); this.set("aspect",this.aspect);
    this.set("fade",c.thickness); this.set("cap",4); this.bind("vel",v.a,0); this.bind("src",v.a,1); this.draw(v.b); this.flip(v);
    this.set("fade",c.fade); this.set("cap",2.6); this.bind("vel",v.a,0); this.bind("src",this.dye.a,1); this.draw(this.dye.b); this.flip(this.dye);
  }

  render(){
    if(!this.ok) return;
    this.use("show"); this.bind("dye",this.dye.a,0); this.set("px",1/this.H/this.aspect,1/this.H);
    this.set("top",...this.sky.top); this.set("low",...this.sky.low); this.set("day",this.sky.day);
    this.set("veil",...this.veil); this.set("aspect",this.aspect); this.set("time",this.time % 1000); this.set("glow",this.cfg.glow);
    const a = new Float32Array(16);
    this.ripples.forEach((r,i) => a.set([r.x/this.aspect, r.y, r.age*.62, r.power*Math.exp(-r.age*3)], i*4));
    this.gl.uniform4fv(this.cur.u.rip, a);
    this.draw(null);
  }

  // Called with the real time between frames. Steps the quality down when the phone struggles.
  watch(ms){
    if(this.cfg.quality !== "auto" || !this.ok || ms > 250) return;
    if(this.warm++ < 20) return;
    this.avg += (ms-this.avg)*.08;
    this.slow = this.avg > 21 ? this.slow+1 : 0;
    if(this.slow > 24 && this.level < LEVELS.length-1){ this.level++; this.slow = 0; this.warm = 0; this.avg = 16; this.resize(true); }
  }
}
window.NightFluid = Fluid;
})();
