/* Night Owl: springs, touch, jelly letters, owl, moon. One loop drives everything. */
(() => {
"use strict";
const S = window.SETTINGS, $ = s => document.querySelector(s), root = document.documentElement;
const clamp = (v,a,b) => Math.min(b, Math.max(a, v)), mix = (a,b,t) => a+(b-a)*t;
const rgb = h => [1,3,5].map(i => parseInt(h.slice(i,i+2),16)/255);

/* ---------- spring ---------- */
class Spring {
  constructor(x = 0, stiff = 170, damp = 13){ this.x = this.to = x; this.v = 0; this.k = stiff*S.bounce.stiffness; this.c = damp*S.bounce.damping; }
  step(dt){
    const n = Math.ceil(dt/.0085), h = dt/n;             // small steps keep it smooth at any frame rate
    for(let i=0;i<n;i++){ this.v += (this.k*(this.to-this.x) - this.c*this.v)*h; this.x += this.v*h; }
    return this.x;
  }
}

const fluid = new NightFluid($("#liquid"), S.liquid);
const FINGERS = S.colours.fingers.map(rgb);
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let calm = false, now = performance.now(), lastTouch = -9999;
const power = () => calm ? .3 : 1;
let veil = null;                                // where the headline sits
const ticks = [], shocks = [];                 // other parts of the page can join the loop or feel a shock
const shock = (x,y,p) => { for(const f of shocks) f(x,y,p*power()); };

/* ---------- sound: off until asked ---------- */
const Sound = {
  on:false, ctx:null,
  toggle(){
    this.on = !this.on;
    if(this.on){ this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); this.ctx.resume(); this.note(0,.5); }
    return this.on;
  },
  note(step, vol = .4, len = 1.1){
    if(!this.on || !this.ctx) return;
    const scale = [0,3,5,7,10,12,15,17,19,22], c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.value = 196*Math.pow(2, scale[((step%10)+10)%10]/12);
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol*.22,t+.02); g.gain.exponentialRampToValueAtTime(.0004,t+len);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t+len+.05);
  }
};

/* ---------- fingers, pen and mouse ---------- */
const hands = new Map(); let nextColour = 0;
const fresh = e => ({ x:e.clientX, y:e.clientY, px:e.clientX, py:e.clientY, vx:0, vy:0, sx:e.clientX, sy:e.clientY,
  down:false, charge:0, since:0, still:0, colour:FINGERS[nextColour++ % FINGERS.length], type:e.pointerType, busy:false });

addEventListener("pointerdown", e => {
  let h = hands.get(e.pointerId);
  if(!h || e.pointerType !== "mouse") hands.set(e.pointerId, h = fresh(e));
  h.x = h.px = h.sx = e.clientX; h.y = h.py = h.sy = e.clientY;
  h.down = true; h.since = now; h.charge = 0; h.still = 0; h.moved = false;
  h.busy = !!e.target.closest("button,a,input,[role=slider],[data-own-touch]");
  lastTouch = now;
}, { passive:true });
addEventListener("pointermove", e => {
  let h = hands.get(e.pointerId);
  if(!h){ if(e.pointerType !== "mouse") return; hands.set(e.pointerId, h = fresh(e)); }
  h.x = e.clientX; h.y = e.clientY; lastTouch = now;
  if(Math.hypot(h.x-h.sx, h.y-h.sy) > 12) h.moved = true;
}, { passive:true });
const lift = (e, cancelled) => {
  const h = hands.get(e.pointerId); if(!h) return;
  if(h.down && !cancelled){
    if(h.charge > .22) burst(h.x, h.y, h.charge);
    else if(!h.moved){
      fluid.ripple(h.x, h.y, power()); fluid.stroke(h.x,h.y,h.x,h.y,0,0,h.colour,.5,1.3); shock(h.x,h.y,.45);
      Sound.note(Math.round(h.x/innerWidth*9), .4);
    }
  }
  h.down = false; h.charge = 0;
  if(e.pointerType !== "mouse") hands.delete(e.pointerId);
  else h.colour = FINGERS[nextColour++ % FINGERS.length];
};
addEventListener("pointerup", e => lift(e,false), { passive:true });
addEventListener("pointercancel", e => lift(e,true), { passive:true });   // the browser took the finger to scroll
document.addEventListener("pointerleave", e => { if(e.pointerType === "mouse") hands.delete(e.pointerId); });
addEventListener("blur", () => hands.clear());
// Holding a finger down gathers light, so it should not open the long-press menu there
$(".hero").addEventListener("contextmenu", e => { if([...hands.values()].some(h => h.down && h.type !== "mouse")) e.preventDefault(); });

function burst(x, y, charge){
  const p = charge*power();
  fluid.pull(x,y, 3.4*p*S.liquid.burst, .8*p, .11+.09*charge);
  FINGERS.forEach((c,i) => {
    const a = i/FINGERS.length*Math.PI*2+x, d = 34+70*charge;
    fluid.stroke(x,y,x+Math.cos(a)*d,y+Math.sin(a)*d, Math.cos(a)*1.5*p, Math.sin(a)*1.5*p, c, .6*charge, .7);
  });
  fluid.ripple(x,y,1.5*p); shock(x,y,1.5*charge);
  [0,2,4].forEach((n,i) => setTimeout(() => Sound.note(n+3,.4,1.8), i*70));
}

function feelHands(dt){
  const H = innerHeight;
  for(const [id,h] of hands){
    if(!h.down && now-lastTouch > 6000){ hands.delete(id); continue; }   // a parked mouse lets go
    const dx = h.x-h.px, dy = h.y-h.py, k = 1-Math.exp(-dt*30);
    h.vx = mix(h.vx, dx/dt, k); h.vy = mix(h.vy, dy/dt, k);
    const speed = Math.hypot(dx,dy);
    if(speed > .1){
      const f = (h.down ? 1 : .42)*S.liquid.push*power(), lim = 2.6;
      const vx = clamp(dx/dt/H*f,-lim,lim), vy = clamp(dy/dt/H*f,-lim,lim);
      fluid.stroke(h.px,h.py,h.x,h.y,vx*.55,vy*.55,h.colour,Math.min(.34,speed/H*(h.down ? 9 : 3.6)),h.down ? 1 : .8);
    }
    h.still = speed < 2.5 ? h.still+dt : Math.max(0,h.still-dt*3);
    if(h.down && !h.busy && h.still > .18){                  // hold: gather light
      h.charge = Math.min(1, h.charge+dt/1.3);
      const a = now*.004;
      fluid.pull(h.x,h.y,-7*h.charge*power()*dt*S.liquid.push, 4.5*h.charge*power()*dt, .2);
      const r = 74*(1.15-h.charge);
      FINGERS.slice(0,3).forEach((c,i) => { const t = a+i*2.09; fluid.stroke(h.x+Math.cos(t)*r,h.y+Math.sin(t)*r,h.x+Math.cos(t)*r,h.y+Math.sin(t)*r,0,0,c,1.5*dt,.34); });
      fluid.stroke(h.x,h.y,h.x,h.y,0,0,h.colour,2.4*h.charge*dt,.45+.3*h.charge);
    }
    h.px = h.x; h.py = h.y;
  }
}

/* ---------- the light wanders when nobody is touching ---------- */
const drifters = S.colours.fingers.slice(0,4).map((c,i) => ({ c:rgb(c), s:i*17.3, x:null, y:null }));
let idleAmount = 1;
function drift(dt){
  const idle = now-lastTouch > S.liquid.idleAfter*1000;
  idleAmount = mix(idleAmount, idle ? 1 : .3, 1-Math.exp(-dt*1.2));
  const t = now*.001*S.liquid.driftSpeed*(calm ? .45 : 1), W = innerWidth, H = innerHeight;
  for(const d of drifters){
    const x = W*(.5+.56*Math.sin(t*.23+d.s)*Math.cos(t*.11+d.s*2)), y = H*(.52+.5*Math.sin(t*.19+d.s*3.1));
    if(d.x !== null){
      const g = 1.6*idleAmount*(calm ? .5 : 1);
      fluid.stroke(d.x,d.y,x,y,(x-d.x)/dt/H*.12*g+Math.sin(t*1.3+d.s)*.012*g,(y-d.y)/dt/H*.12*g+Math.cos(t*1.1+d.s)*.012*g,d.c,.95*dt*(.4+.6*idleAmount),2.9);
    }
    d.x = x; d.y = y;
  }
}

/* ---------- jelly letters ---------- */
const letters = [], heads = [...document.querySelectorAll(".jelly")];
for(const h of heads){
  const rows = (h.dataset.rows || h.textContent).split("|");
  h.innerHTML = `<span class="sr">${rows.join(" ")}</span>`;
  for(const r of rows){
    const row = document.createElement("span"); row.className = "row"; row.ariaHidden = "true";
    r.split(" ").forEach((word,n) => {
      if(n) row.append(" ");
      const w = document.createElement("b"); row.append(w);
      for(const ch of word){
        const i = document.createElement("i"); i.textContent = ch; w.append(i);
        letters.push({ el:i, row, x:new Spring(0,150,9), y:new Spring(0,150,9), s:new Spring(0,210,10), r:new Spring(0,120,8), cx:0, cy:0 });
      }
    });
    h.append(row);
  }
}
let veils = [], dance = 0;
function measure(){
  for(const l of letters) l.el.style.transform = "none";
  for(const l of letters){ const b = l.el.getBoundingClientRect(); l.cx = b.left+b.width/2; l.cy = b.top+scrollY+b.height/2; }
  veils = [...document.querySelectorAll("[data-veil]")].map(e => { const b = e.getBoundingClientRect(); return { left:b.left, top:b.top+scrollY, width:b.width, height:b.height }; });
  veil = veils[0];
}
function jelly(dt){
  const R = clamp(innerWidth*.2,90,190), J = S.bounce.jelly*(calm ? .25 : 1), sy = scrollY, H = innerHeight;
  letters.forEach((l,i) => {
    const Y = l.cy-sy; if(Y < -120 || Y > H+120) return;
    let tx = 0, ty = dance*Math.sin(now*.0058+i*.7)*13*power(), ts = 0, tr = dance*Math.cos(now*.0058+i*.7)*7*power();
    for(const h of hands.values()){
      const dx = l.cx-h.x, dy = Y-h.y, d = Math.hypot(dx,dy)+.01, f = Math.exp(-(d*d)/(R*R));
      if(f < .01) continue;
      const g = f*J*(h.down ? 1.35 : 1);
      tx += dx/d*Math.min(1,d/30)*26*g; ty += dy/d*Math.min(1,d/30)*22*g; ts += .3*g; tr += dx/R*24*g;
      l.x.v += clamp(h.vx,-2400,2400)*f*J*dt*5; l.y.v += clamp(h.vy,-2400,2400)*f*J*dt*4;
    }
    // neighbours tug each other, so a poke travels along the word
    for(const n of [letters[i-1],letters[i+1]]) if(n && n.row === l.row){ tx += (n.x.x-l.x.x)*.34; ty += (n.y.x-l.y.x)*.42; }
    l.x.to = tx; l.y.to = ty; l.s.to = ts; l.r.to = tr;
    const x = l.x.step(dt), y = l.y.step(dt), s = l.s.step(dt), r = l.r.step(dt);
    if(Math.abs(x)+Math.abs(y)+Math.abs(r)+Math.abs(s)*50+Math.abs(l.y.v)*.02 < .03){ if(l.moved){ l.moved = false; l.el.style.transform = "none"; } return; }
    l.moved = true;
    const st = clamp(l.y.v*.00035,-.28,.28), sk = clamp(-l.x.v*.028,-26,26);
    l.el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${r.toFixed(2)}deg) skewX(${sk.toFixed(2)}deg) scale(${(1+s*.8-st*.5).toFixed(3)},${(1+s+st).toFixed(3)})`;
  });
}
shocks.push((x,y,p) => {
  for(const l of letters){ const dx = l.cx-x, dy = l.cy-scrollY-y, d = Math.hypot(dx,dy)+40, f = p*520*Math.exp(-d/420)*S.bounce.jelly;
    l.x.v += dx/d*f; l.y.v += dy/d*f; l.s.v += p*2.2*Math.exp(-d/320); }
});

/* ---------- owl ---------- */
const owlBtn = $("#owl"), lean = $("#lean"), faceG = $("#facemove"), looks = document.querySelectorAll(".look"), say = $("#say"), line = $("#line");
const owl = { a:new Spring(0,95,8), x:new Spring(0,110,10), q:new Spring(0,190,9), lx:new Spring(0,170,17), ly:new Spring(0,170,17), bub:new Spring(1,230,13), box:null, hold:0 };
let baseFace = "idle";
function setFace(f){ if(owlBtn.dataset.face !== f) owlBtn.dataset.face = f; }
function speak(text, face, secs = 2.6){
  line.textContent = text; owl.bub.x = .9; owl.bub.v = 1;
  if(face){ setFace(face); owl.hold = secs; }
}
function owlTick(dt){
  if(!owl.box || scrollY > innerHeight) return;
  const cx = owl.box.x, cy = owl.box.y-scrollY; let h = null;
  for(const k of hands.values()) if(!h || k.down) h = k;
  let tx = Math.sin(now*.0006)*.16+dance*Math.sin(now*.0058)*.9, ty = .06, near = 0;
  if(h && (h.type !== "mouse" || now-lastTouch < 6000)){
    tx = clamp((h.x-cx)/(innerWidth*.36),-1,1); ty = clamp((h.y-cy)/(innerHeight*.4),-1,1); near = h.down ? 1 : .7;
  } else near = .6;
  const m = S.bounce.lean*(calm ? .35 : 1)*near;
  owl.a.to = tx*15*m; owl.x.to = tx*11*m; owl.lx.to = tx*(calm ? 3 : 6); owl.ly.to = ty*4.5;
  owl.q.to = h && h.down ? -ty*.05*m : 0;
  const a = owl.a.step(dt), x = owl.x.step(dt), q = clamp(owl.q.step(dt),-.3,.3), lx = owl.lx.step(dt), ly = owl.ly.step(dt);
  lean.setAttribute("transform", `translate(${x.toFixed(2)} 0) rotate(${a.toFixed(2)} 140 240) translate(140 240) skewX(${(-owl.a.v*.05).toFixed(2)}) scale(${(1-q*.7).toFixed(3)} ${(1+q).toFixed(3)}) translate(-140 -240)`);
  faceG.setAttribute("transform", `translate(${(lx*.95).toFixed(2)} ${(ly*.8).toFixed(2)})`);
  looks.forEach(l => l.setAttribute("transform", `translate(${(lx*.75).toFixed(2)} ${(ly*.75).toFixed(2)})`));
  owl.bub.to = 1; const b = owl.bub.step(dt); say.style.transform = `rotate(${(a*.12).toFixed(2)}deg) scale(${(2-b).toFixed(3)},${b.toFixed(3)})`;
  if(owl.hold > 0 && (owl.hold -= dt) <= 0) setFace(baseFace);
}
const POKES = ["Hoo! That tickles. Do it again.","I'm awake. I was resting my face.","Boop received. Filing it under 'nice'.","Careful, there's tea in this wing."];
let poke = 0;
owlBtn.addEventListener("click", e => {
  owl.q.v -= 3.2*power(); owl.a.v += (Math.random()-.5)*160*power();
  document.dispatchEvent(new Event("owltap")); speak(POKES[poke++ % POKES.length], moon.p > .8 ? "wow" : "happy", 2.4); Sound.note(5+poke%4,.5);
  if(!e.detail){ const b = owl.box; fluid.ripple(b.x,b.y-scrollY,power()); }
});
shocks.push((x,y,p) => { if(!owl.box) return; const d = Math.hypot(owl.box.x-x,owl.box.y-scrollY-y); const f = p*Math.exp(-d/500);
  owl.a.v += Math.sign(owl.box.x-x||1)*150*f; owl.q.v -= 2.4*f; if(f > .4 && owl.hold <= 0){ setFace("wow"); owl.hold = 1; } });

/* ---------- moon, arc and time of day ---------- */
const moonEl = $("#moon"), arcPath = $("#arc"), tip = $("#tip"), stage = $("#stage"), discs = { moon:$("#mooncolour"), sun:$("#suncolour"), rays:$("#rays") };
const moon = { p:0, s:new Spring(.07,120,13), wob:new Spring(0,200,9), drag:null, geo:null };
const LINES = [[.0,"3 AM. The snacks are asleep. We are not."],[.22,"4 AM. Even the moon is on her second coffee."],[.45,"5 AM. The birds are warming up. Amateurs."],[.68,"6 AM. Is that sun? Who invited the sun?"],[.88,"Good morning. That's my bedtime. Hoo-night."]];
let chapter = 0;
const SKY = S.colours.sky.map(([p,a,b]) => [p,rgb(a),rgb(b)]);
const lin = c => c <= .04045 ? c/12.92 : Math.pow((c+.055)/1.055,2.4);
const bright = c => .2126*lin(c[0])+.7152*lin(c[1])+.0722*lin(c[2]);
const css = c => `rgb(${c.map(v => Math.round(v*255)).join(" ")})`;

function layout(){
  const host = innerWidth >= 760 ? $(".hero") : stage, hb = host.getBoundingClientRect(), wide = innerWidth >= 760, m = moonEl.offsetWidth/2;
  const W = hb.width, H = hb.height, edge = wide ? Math.max(m+30,W*.09) : m+6, peak = wide ? m*.5 : m+8;
  const owlTop = owlBtn.getBoundingClientRect().top-hb.top;
  const base = wide ? Math.min(H*.6,W*.58) : Math.min(peak+H*.24, owlTop+owlBtn.offsetHeight*.42);
  moon.geo = { a:edge, b:W-edge, base, rise:Math.max(20,base-peak), top:hb.top+scrollY, left:hb.left };
  let d = ""; for(let i=0;i<=40;i++){ const q = where(i/40); d += (i ? "L" : "M")+q[0].toFixed(1)+" "+q[1].toFixed(1); } arcPath.setAttribute("d",d);
  const b = owlBtn.getBoundingClientRect(); owl.box = { x:b.left+b.width/2, y:b.top+scrollY+b.height*.45 };
  measure();
}
const where = t => { const g = moon.geo; return [mix(g.a,g.b,t), g.base-Math.sin(clamp(t,-.05,1.05)*Math.PI)*g.rise]; };

function sky(p){
  let i = 0; while(i < SKY.length-2 && p > SKY[i+1][0]) i++;
  const A = SKY[i], B = SKY[i+1], t = clamp((p-A[0])/(B[0]-A[0]),0,1);
  const top = A[1].map((v,k) => mix(v,B[1][k],t)), low = A[2].map((v,k) => mix(v,B[2][k],t));
  fluid.sky.top = top; fluid.sky.low = low; fluid.sky.day = clamp((p-.35)/.5,0,1);
  const L = bright(top.map((v,k) => mix(low[k],v,.86))), was = root.dataset.light;
  const light = L > (was === "day" ? .165 : .185) ? "day" : "night";
  if(light !== was){ root.dataset.light = light; $("meta[name=theme-color]").content = css(top); }
  if(!fluid.ok){ root.style.setProperty("--sky-top",css(top)); root.style.setProperty("--sky-low",css(low)); }
}
function moonTick(dt){
  if(!moon.geo) return;
  const s = moon.s, old = where(s.x), prev = s.x; s.step(dt);
  const at = where(s.x), p = clamp((s.x-.07)/.86,0,1), v = (s.x-prev)/dt;
  moon.wob.to = 0; const w = moon.wob.step(dt), g = moon.geo;
  const vx = (at[0]-old[0])/dt, vy = (at[1]-old[1])/dt, sp = Math.hypot(vx,vy), st = clamp(sp*.00016,0,.3)*(calm ? .3 : 1), an = Math.atan2(vy,vx)*57.3;
  const grab = moon.drag ? 1.1 : 1;
  moonEl.style.transform = `translate3d(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px,0) rotate(${an.toFixed(1)}deg) scale(${(grab+st+w).toFixed(3)},${(grab-st*.7-w).toFixed(3)}) rotate(${(-an).toFixed(1)}deg)`;
  tip.style.transform = `translate3d(${(at[0]+moonEl.offsetWidth*.62).toFixed(1)}px,${(at[1]-16).toFixed(1)}px,0)`;
  const X = at[0]+g.left, Y = at[1]+g.top-scrollY;
  const near = veil && innerWidth >= 760 && Math.abs(X-veil.left-veil.width/2) < veil.width/2+70 && Math.abs(Y+scrollY-veil.top-veil.height/2) < veil.height/2+50;
  if(near !== moon.near){ moon.near = near; $("h1").classList.toggle("over-moon",!!near); }
  if(Y > -200){
    if(sp > 14) fluid.stroke(old[0]+g.left,old[1]+g.top-scrollY,X,Y,clamp(vx/innerHeight*.5,-1.6,1.6),clamp(vy/innerHeight*.5,-1.6,1.6),MOONLIGHT,Math.min(.2,sp*.00022),1.2);
    else fluid.stroke(X,Y,X,Y,0,0,MOONLIGHT,.32*dt,1.9);
  }
  if(Math.abs(p-moon.p) > .0004 || moon.first !== false){
    moon.first = false; moon.p = p; sky(p);
    const sun = clamp((p-.5)/.35,0,1);
    discs.moon.style.opacity = 1-sun; discs.sun.style.opacity = sun; discs.rays.style.opacity = sun;
    const mins = 180+Math.round(p*42)*5, clock = `${Math.floor(mins/60)}:${String(mins%60).padStart(2,"0")} AM`;
    if(moonEl.getAttribute("aria-valuetext") !== clock){ moonEl.setAttribute("aria-valuenow",Math.round(p*100)); moonEl.setAttribute("aria-valuetext",clock); }
    let c = 0; LINES.forEach((l,i) => { if(p >= l[0]) c = i; });
    baseFace = p > .86 ? "sleep" : p > .55 ? "drowsy" : "idle";
    if(c !== chapter){ chapter = c; speak(LINES[c][1]); owl.hold = 0; Sound.note(c*2,.35); }
    if(owl.hold <= 0) setFace(baseFace);
  }
  discs.rays.setAttribute("transform",`rotate(${(now*.004*(calm ? 0 : 1)%360).toFixed(2)} 60 60)`);
}
const MOONLIGHT = rgb(S.colours.moon);
moonEl.addEventListener("pointerdown", e => {
  if(e.button) return;
  try { moonEl.setPointerCapture(e.pointerId); } catch {}
  moon.drag = { id:e.pointerId, off:e.clientX-where(moon.s.x)[0], vx:0, x:e.clientX, t:e.timeStamp }; moon.wob.v += 1.2*power(); moon.s.k = 420; moon.s.c = 34;
});
moonEl.addEventListener("pointermove", e => {
  const d = moon.drag; if(!d || d.id !== e.pointerId) return;
  const g = moon.geo; let t = (e.clientX-d.off-g.a)/(g.b-g.a);
  if(t < .07) t = .07-(.07-t)*.25; if(t > .93) t = .93+(t-.93)*.25;       // stretchy ends
  moon.s.to = t; const ms = Math.max(4,e.timeStamp-d.t); d.vx = mix(d.vx,(e.clientX-d.x)/ms*1000,.4); d.x = e.clientX; d.t = e.timeStamp;
  tip.classList.add("gone");
});
const drop = e => {
  const d = moon.drag; if(!d || d.id !== e.pointerId) return; moon.drag = null;
  const throwBy = e.type === "pointerup" && e.timeStamp-d.t < 80 ? d.vx*.22/(moon.geo.b-moon.geo.a) : 0;
  moon.s.k = 60; moon.s.c = 9; moon.s.to = clamp(moon.s.to+throwBy,.07,.93); moon.wob.v += 1.6*power();
};
moonEl.addEventListener("pointerup",drop); moonEl.addEventListener("pointercancel",drop);
moonEl.addEventListener("keydown", e => {
  const j = { ArrowRight:.06, ArrowUp:.06, ArrowLeft:-.06, ArrowDown:-.06, PageUp:.2, PageDown:-.2 }[e.key];
  if(j === undefined && e.key !== "Home" && e.key !== "End") return;
  e.preventDefault(); moon.s.k = 90; moon.s.c = 14; tip.classList.add("gone");
  moon.s.to = e.key === "Home" ? .07 : e.key === "End" ? .93 : clamp(moon.s.to+j,.07,.93);
});

/* ---------- buttons ---------- */
function setCalm(v){ calm = v; root.classList.toggle("calm",v); $("#calm").setAttribute("aria-pressed",v); }
$("#calm").addEventListener("click", () => setCalm(!calm));
$("#sound").addEventListener("click", () => { const on = Sound.toggle(); $("#sound").setAttribute("aria-pressed",on); });
setCalm(reduce.matches); reduce.addEventListener("change", e => setCalm(e.matches));

/* ---------- the loop ---------- */
let last = 0, frame = 0, lastScroll = scrollY;
function veilNow(dt){                                                      // dim the light behind whichever words are on screen
  const W = innerWidth, H = fluid.H || innerHeight; let b = null, best = 1e9;
  for(const v of veils){ const d = Math.abs(v.top-scrollY+v.height/2-innerHeight*.4); if(d < best){ best = d; b = v; } }
  if(!b) return;
  const to = [(b.left+b.width/2)/W, 1-(b.top-scrollY+b.height/2)/H, b.width/W*.62, b.height/H*.72], k = b === veilNow.was ? 1 : 1-Math.exp(-dt*7);
  fluid.veil = fluid.veil.map((v,i) => mix(v,to[i],k)); if(Math.abs(fluid.veil[1]-to[1]) < .03) veilNow.was = b;
}
function loop(t){
  frame = requestAnimationFrame(loop);
  const ms = last ? t-last : 16; last = t; now = t;
  const real = clamp(ms/1000,.001,.05);
  feelHands(real); drift(real);
  const ds = scrollY-lastScroll; lastScroll = scrollY;                   // scrolling stirs the liquid too
  if(Math.abs(ds) > 1) for(const k of [.2,.8]) fluid.stroke(innerWidth*k,innerHeight*.5,innerWidth*k,innerHeight*.5,0,clamp(-ds/innerHeight*4,-.5,.5)*power(),MOONLIGHT,0,3);
  jelly(real); owlTick(real); moonTick(real); for(const f of ticks) f(real);
  veilNow(real); fluid.step(Math.min(real,.034)); fluid.render(); fluid.watch(ms);
}
function play(){ cancelAnimationFrame(frame); last = 0; if(!document.hidden) frame = requestAnimationFrame(loop); }
document.addEventListener("visibilitychange", () => { hands.clear(); play(); });
const onRefresh = [];
function refresh(){ fluid.resize(); layout(); for(const f of onRefresh) f(); }
let rz = 0;
const later = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(refresh); };
addEventListener("resize", later); new ResizeObserver(later).observe(document.body);
refresh(); document.fonts && document.fonts.ready.then(refresh);

// Fill the first frame with light, so the page never opens empty
(() => {
  const W = innerWidth, H = innerHeight;
  for(let i=0;i<9;i++){ const a = i*2.4, x = W*(.5+.46*Math.cos(a)), y = H*(.52+.44*Math.sin(a*1.7));
    fluid.stroke(x,y,x+90*Math.cos(a+1.6),y+90*Math.sin(a+1.6),Math.cos(a+1.6)*.55,Math.sin(a+1.6)*.55,FINGERS[i%4],.42,2.4); }
  for(let i=0;i<40;i++) fluid.step(.016);
})();
play();

window.NightOwl = { fluid, Spring, Sound, hands, ticks, shocks, shock, speak, setFace, owl, moon, burst, power, refresh, isCalm:() => calm,
  onRefresh, FINGERS, rgb, clamp, mix, now:() => now, setDance:v => { dance = v; } };
})();
