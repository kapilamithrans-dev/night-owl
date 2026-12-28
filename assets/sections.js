/* Night Owl: mood bubbles, live AI, game, cards, disco. Everything joins the one loop in main.js. */
(() => {
"use strict";
const N = window.NightOwl, S = window.SETTINGS, { Spring, fluid, hands, ticks, shocks, shock, power, Sound, clamp, FINGERS, rgb } = N;
const $ = s => document.querySelector(s), root = document.documentElement;
const pick = a => a[Math.random()*a.length|0], rand = (a,b) => a+Math.random()*(b-a);

/* Knows if a block is on screen, and where it sits on the page */
const blocks = new Map();
const eye = new IntersectionObserver(es => es.forEach(e => { blocks.get(e.target).on = e.isIntersecting; }), { rootMargin:"60px" });
function track(el){ const b = { el, on:false, x:0, y:0, w:0, h:0 }; blocks.set(el,b); eye.observe(el); return b; }
N.onRefresh.push(() => { for(const b of blocks.values()){ const r = b.el.getBoundingClientRect(); b.x = r.left; b.y = r.top+scrollY; b.w = r.width; b.h = r.height; } fit(); });

/* ---------- more owls, cloned from the hero drawing ---------- */
const owls = [];
function makeOwl(id, base){
  const host = $(id), svg = $("#owl svg").cloneNode(true); host.append(svg);
  const lean = svg.querySelector("#lean"), face = svg.querySelector("#facemove"); svg.querySelectorAll("#lean,#facemove").forEach(e => e.removeAttribute("id"));
  svg.setAttribute("aria-hidden","true");
  const o = { host, lean, face, looks:svg.querySelectorAll(".look"), a:new Spring(0,95,8), q:new Spring(0,190,9), lx:new Spring(0,170,17), ly:new Spring(0,170,17), base, hold:0, aim:null, box:track(host),
    show(f,secs){ host.dataset.face = f; o.hold = secs; }, rest(f){ o.base = f; if(o.hold <= 0 && host.dataset.face !== f) host.dataset.face = f; } };
  owls.push(o); return o;
}
ticks.push(dt => {
  for(const o of owls){
    if(!o.box.on) continue;
    const cx = o.box.x+o.box.w/2, cy = o.box.y-scrollY+o.box.h*.45; let p = o.aim, near = .8;
    if(!p) for(const h of hands.values()) if(!p || h.down) p = h;
    const awake = o.host.dataset.face !== "sleep", m = S.bounce.lean*(N.isCalm() ? .35 : 1)*(awake ? 1 : .25);
    const tx = p ? clamp((p.x-cx)/(innerWidth*.36),-1,1) : Math.sin(N.now()*.0007+cx)*.3, ty = p ? clamp((p.y-cy)/(innerHeight*.4),-1,1) : 0;
    o.a.to = tx*14*m*near+disco.level*Math.sin(N.now()*.0058)*10*power(); o.lx.to = tx*6; o.ly.to = ty*4.5;
    const a = o.a.step(dt), q = clamp(o.q.step(dt),-.3,.3), x = o.lx.step(dt), y = o.ly.step(dt);
    o.lean.setAttribute("transform",`rotate(${a.toFixed(2)} 140 240) translate(140 240) scale(${(1-q*.7).toFixed(3)} ${(1+q).toFixed(3)}) translate(-140 -240)`);
    o.face.setAttribute("transform",`translate(${x.toFixed(2)} ${(y*.8).toFixed(2)})`);
    o.looks.forEach(l => l.setAttribute("transform",`translate(${(x*.75).toFixed(2)} ${(y*.75).toFixed(2)})`));
    if(o.hold > 0 && (o.hold -= dt) <= 0) o.host.dataset.face = o.base;
  }
});

/* ---------- mood bubbles ---------- */
const MOODS = [
  ["Sleepy","#A996FF",1.0,["Excellent. You are now qualified to be an owl.","Your pillow filed a missing person report. Go home to it.","Close your eyes for ten seconds. If it goes well, keep going."]],
  ["Stressed","#FF8FA3",1.08,["That's a lot for one brain. Unclench your jaw. I'll unclench my beak.","One thing at a time. The other things can queue politely.","Breathe out slowly. Longer. You sound like a very calm kettle."]],
  ["Proud","#FFD166",.94,["As you should be! I told the moon. She's impressed, and she's seen things.","Write it down so tomorrow-you can be smug too.","Permission to strut across the kitchen. Quietly. People are sleeping."]],
  ["Lonely","#5AA9FF",1.0,["I'm glad you popped by. Is there one person you could message tomorrow?","The night makes rooms feel bigger. You still matter in every one of them.","Sit with me a bit. I don't say much, but I blink supportively."]],
  ["Hungry","#3DE8D0",1.03,["Toast. The answer is toast. What was the question?","Eat something real, not just the corner of a biscuit packet.","A snack is a tiny hug for your insides. Go on."]],
  ["Bored","#FFB07A",.94,["Try staring at me. I've been told I'm riveting for about nine seconds.","Boredom is just your brain asking for its pyjamas.","Count my feathers. Text me when you reach a million."]],
  ["Giggly","#FF9BE0",.98,["Everything is funnier at 3 AM. That's science. Probably.","Hoo's there? See, you're already laughing. Easy crowd.","Laugh quietly. Or loudly into a hoodie. That's what mine's for."]],
  ["Overthinking","#8FE3A8",1.2,["Your thoughts are doing laps. Offer them a chair.","Write it down and close the notebook. The notebook can worry now.","That thing you said in 2019? Nobody remembers. I checked."]]
];
const field = $("#field"), moodOwl = makeOwl("#moodowl","idle"), fieldBox = track(field), peek = $("#peek .say"), peekS = new Spring(1,230,13);
const bubbles = MOODS.map(([name,hex,size,lines],i) => {
  const el = document.createElement("button"); el.type = "button"; el.className = "bub"; el.textContent = name; el.style.setProperty("--c",hex);
  field.insertBefore(el,$("#peek"));
  const b = { el, size, lines, said:0, colour:rgb(hex), x:0, y:0, vx:0, vy:0, r:50, grow:new Spring(1,130,9), q:new Spring(0,260,9), an:0, drag:null, gone:0, seed:i*2.4 };
  b.grow.x = 0;
  el.addEventListener("pointerdown", e => { if(e.button || b.gone) return; try { el.setPointerCapture(e.pointerId); } catch {}
    b.drag = { id:e.pointerId, x:e.clientX, y:e.clientY, sx:e.clientX, sy:e.clientY }; b.moved = false; b.q.v += 2.2*power(); b.an = 90; });
  el.addEventListener("pointermove", e => { const d = b.drag; if(!d || d.id !== e.pointerId) return; d.x = e.clientX; d.y = e.clientY; if(Math.hypot(d.x-d.sx,d.y-d.sy) > 10) b.moved = true; });
  const drop = e => { if(b.drag && b.drag.id === e.pointerId){ b.drag = null; const s = Math.hypot(b.vx,b.vy), m = 1900; if(s > m){ b.vx *= m/s; b.vy *= m/s; } } };
  el.addEventListener("pointerup",drop); el.addEventListener("pointercancel",drop);
  el.addEventListener("click", e => { if(b.gone || (e.detail && b.moved)){ b.moved = false; return; } pop(b); });
  return b;
});
let placed = false;
function fit(){
  const W = fieldBox.w, H = fieldBox.h; if(!W) return;
  const base = clamp(W*.128,46,78);
  bubbles.forEach((b,i) => { b.r = base*b.size; b.el.style.width = b.el.style.height = b.r*2+"px"; b.el.style.margin = `${-b.r}px 0 0 ${-b.r}px`;
    if(!placed){ const c = W > 700 ? 4 : 3; b.x = W*((i%c+.5)/c)+rand(-9,9); b.y = b.r+20+Math.floor(i/c)*base*2.25; }
    b.x = clamp(b.x,b.r,W-b.r); b.y = clamp(b.y,b.r,H-104-b.r); });
  placed = true;
}
function pop(b){
  const X = b.x+fieldBox.x, Y = b.y+fieldBox.y-scrollY;
  b.gone = 1.7; b.grow.to = 1.7; b.drag = null;
  for(let i=0;i<6;i++){ const a = i/6*6.283; fluid.stroke(X,Y,X+Math.cos(a)*b.r*1.3,Y+Math.sin(a)*b.r*1.3,Math.cos(a)*.7*power(),Math.sin(a)*.7*power(),b.colour,.34,.8); }
  fluid.ripple(X,Y,power()); shock(X,Y,.5); Sound.note(2+b.seed|0,.5);
  for(const o of bubbles) if(o !== b){ const dx = o.x-b.x, dy = o.y-b.y, d = Math.hypot(dx,dy)+1, f = 300*Math.exp(-d/190)*power(); o.vx += dx/d*f; o.vy += dy/d*f; }
  $("#moodline").textContent = b.lines[b.said++ % b.lines.length]; peekS.x = .88; moodOwl.show(pick(["happy","happy","wow"]),2.6); moodOwl.q.v -= 3*power();
}
function bubbleStep(h){
  const W = fieldBox.w, floor = 104, H = fieldBox.h-floor, k = power(), t = N.now()*.001;     // the floor is the top of the owl's words
  const block = { x:W/2, y:H-54, r:W < 760 ? 82 : 100 };                       // they bounce off the owl too
  for(const b of bubbles){
    if(b.drag){
      const tx = b.drag.x-fieldBox.x, ty = b.drag.y-fieldBox.y+scrollY;
      b.vx += ((tx-b.x)*520-b.vx*30)*h; b.vy += ((ty-b.y)*520-b.vy*30)*h;
    } else {
      b.vx += Math.sin(t*.5+b.seed)*13*k*h; b.vy += (Math.cos(t*.4+b.seed*1.7)*13*k-(b.y/H-.32)*46)*h;
      const drag = Math.exp(-h*.75); b.vx *= drag; b.vy *= drag;
      for(const p of hands.values()){                                             // stirring nearby carries them along
        if(p.down && p.busy) continue;
        const dx = b.x+fieldBox.x-p.x, dy = b.y+fieldBox.y-scrollY-p.y, d = Math.hypot(dx,dy), f = Math.exp(-(d*d)/(b.r*b.r*3))*k*h*2.4;
        b.vx += clamp(p.vx,-1500,1500)*f; b.vy += clamp(p.vy,-1500,1500)*f;
      }
    }
    b.x += b.vx*h; b.y += b.vy*h;
    const hit = (nx,ny,into) => { if(into <= 0) return; b.x += nx*into; b.y += ny*into; const v = b.vx*nx+b.vy*ny; if(v < 0){ b.vx -= 1.8*v*nx; b.vy -= 1.8*v*ny; squash(b,nx,ny,-v); } };
    hit(1,0,b.r-b.x); hit(-1,0,b.x+b.r-W); hit(0,1,b.r-b.y); hit(0,-1,b.y+b.r-H);
    const dx = b.x-block.x, dy = b.y-block.y, d = Math.hypot(dx,dy)+.01; hit(dx/d,dy/d,b.r+block.r-d);
  }
  for(let i=0;i<8;i++) for(let j=i+1;j<8;j++){
    const a = bubbles[i], b = bubbles[j]; if(a.gone || b.gone) continue;
    const dx = b.x-a.x, dy = b.y-a.y, d = Math.hypot(dx,dy)+.01, into = a.r+b.r-d; if(into <= 0) continue;
    const nx = dx/d, ny = dy/d, wa = a.drag ? .1 : .5, wb = b.drag ? .1 : .5;
    a.x -= nx*into*wa*.6; a.y -= ny*into*wa*.6; b.x += nx*into*wb*.6; b.y += ny*into*wb*.6;       // soft push, so they press together first
    const v = (b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
    if(v < 0){ const m = v*.92; a.vx += m*nx; a.vy += m*ny; b.vx -= m*nx; b.vy -= m*ny; squash(a,nx,ny,-v); squash(b,nx,ny,-v); }
  }
}
function squash(b,nx,ny,v){ if(v < 24) return; b.an = Math.atan2(ny,nx)*57.3; b.q.v -= Math.min(6,v*.013)*power(); }
ticks.push(dt => {
  if(!fieldBox.on || !placed) return;
  const n = Math.ceil(dt/.0085); for(let i=0;i<n;i++) bubbleStep(dt/n);
  for(const b of bubbles){
    if(b.gone){ b.gone -= dt; if(b.gone <= 0){ b.gone = 0; b.grow.x = 0; b.grow.v = 0; b.grow.to = 1; b.x = rand(b.r,fieldBox.w-b.r); b.y = b.r+rand(0,60); b.vx = b.vy = 0; } }
    const g = Math.max(0,b.grow.step(dt)), sp = Math.hypot(b.vx,b.vy); let q = clamp(b.q.step(dt),-.32,.32), an = b.an;
    if(Math.abs(q) < .035 && sp > 120){ an = Math.atan2(b.vy,b.vx)*57.3; q = Math.min(.17,sp*.00012); }
    b.el.style.opacity = b.gone ? clamp((1.6-g)/.5,0,1) : 1;
    b.el.style.transform = `translate3d(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px,0) rotate(${an.toFixed(1)}deg) scale(${(g*(1+q)).toFixed(3)},${(g*(1-q)).toFixed(3)}) rotate(${(-an).toFixed(1)}deg)`;
  }
  const s = peekS.step(dt); peek.style.transform = `scale(${(2-s).toFixed(3)},${s.toFixed(3)})`;
});
shocks.push((x,y,p) => { if(!fieldBox.on) return; for(const b of bubbles){ const dx = b.x+fieldBox.x-x, dy = b.y+fieldBox.y-scrollY-y, d = Math.hypot(dx,dy)+30, f = p*520*Math.exp(-d/260); b.vx += dx/d*f; b.vy += dy/d*f; } });

/* ---------- live AI ---------- */
const frame = $("#frame"), aiText = $("#aitext"), wake = $("#wake"), tab = $("#newtab"); makeOwl("#aiowl","sleep");
tab.href = S.ai.url; $("#spacelink").href = S.ai.page;
let asked = false;
function failAI(){
  frame.dataset.state = "failed"; frame.querySelector("iframe")?.remove();
  aiText.textContent = "The owl didn't wake up here. It might in its own tab."; tab.hidden = false; wake.hidden = false; wake.textContent = "Try again"; wake.classList.add("soft"); wake.style.color = "#F5F3FF";
}
async function loadAI(){
  asked = true; frame.dataset.state = "loading"; wake.hidden = tab.hidden = true; aiText.textContent = "Shh. The owl is waking up.";
  let done = false; const quit = setTimeout(() => { if(!done){ done = true; failAI(); } }, S.ai.giveUpAfter*1000);
  try {
    const r = await fetch(S.ai.url,{ mode:"cors", credentials:"omit" }).catch(() => fetch(S.ai.url,{ mode:"no-cors", credentials:"omit" }));
    if(r.type !== "opaque" && !r.ok) throw new Error("HTTP "+r.status);
    if(done) return;
    const f = document.createElement("iframe"); f.title = "Talk to the owl, live AI"; f.src = S.ai.url;
    f.addEventListener("load", () => { if(done) return; done = true; clearTimeout(quit); frame.dataset.state = "ready"; });
    frame.prepend(f);
  } catch(e){ if(!done){ done = true; clearTimeout(quit); failAI(); } }
}
wake.addEventListener("click", loadAI);
const net = navigator.connection, thrifty = !S.ai.autoLoad || (net && (net.saveData || net.type === "cellular"));
if(thrifty){ wake.hidden = false; aiText.textContent = "The owl is asleep. Waking it downloads about 75 MB."; }
else { const io = new IntersectionObserver(es => { if(es.some(e => e.isIntersecting) && !asked){ io.disconnect(); loadAI(); } }, { rootMargin:"200px" }); io.observe(frame); }

/* ---------- game: keep the owl awake ---------- */
const arena = $("#arena"), ab = track(arena), gOwl = makeOwl("#gameowl","drowsy"), gcard = $("#gcard"), art = { mug:$("#mug").innerHTML, pil:$("#pil").innerHTML };
const g = { on:false, left:0, score:0, best:0, awake:80, things:[], next:0, bar:new Spring(.8,120,12) };
try { g.best = Math.max(0,parseInt(localStorage.getItem("night-owl-best"),10)||0); } catch {}
const put = (id,v) => { const e = $(id); if(e.textContent !== String(v)) e.textContent = v; };
put("#gbest",g.best); put("#gtime",S.game.seconds); arena.dataset.on = "0";
function clearThings(){ g.things.forEach(t => t.el.remove()); g.things = []; }
function startGame(){
  clearThings(); g.on = true; g.left = S.game.seconds; g.score = 0; g.awake = 80; g.next = .2; g.count = 0; gcard.hidden = true; arena.dataset.on = "1"; gOwl.rest("idle"); arena.tabIndex = -1; arena.focus({ preventScroll:true });
  const top = arena.getBoundingClientRect(); if(top.bottom > innerHeight || top.top < 0) arena.scrollIntoView({ block:"center", behavior:N.isCalm() ? "auto" : "smooth" });
}
function endGame(slept){
  g.on = false; const record = g.score > g.best;
  if(record){ g.best = g.score; try { localStorage.setItem("night-owl-best",g.best); } catch {} }
  g.things.forEach(t => { t.dead = true; });
  $("#gtext").textContent = (slept ? "The pillow won. The owl is snoring. " : "Time! Still awake, slightly vibrating. ")+`You served ${g.score} coffee${g.score === 1 ? "" : "s"}.`+(record ? " New best!" : "");
  $("#gstart").textContent = "Play again"; gcard.hidden = false; arena.dataset.on = "0"; gOwl.hold = 0; gOwl.rest(slept ? "sleep" : "happy"); $("#gstart").focus({ preventScroll:true });
  put("#gbest",g.best); Sound.note(slept ? 0 : 9,.5,1.8);
}
$("#gstart").addEventListener("click", startGame);
function spawn(){
  const side = Math.random() < .5 ? -1 : 1, isMug = g.count%5 === 0 || Math.random() < .6; g.count++;
  const el = document.createElement("div"); el.className = "thing"; el.innerHTML = isMug ? art.mug : art.pil; arena.append(el);
  const edge = Math.min(46,ab.w*.12), y = rand(ab.h*.14,ab.h*.86);
  g.things.push({ el, mug:isMug, side, x:side < 0 ? edge : ab.w-edge, y, hy:y, vx:0, vy:0, s:new Spring(1,150,9), q:new Spring(0,220,9), age:0, fly:0, drag:null, seed:rand(0,9) });
  const t = g.things.at(-1); t.s.x = 0;
}
arena.addEventListener("pointerdown", e => {
  if(!g.on || e.button) return;
  const r = arena.getBoundingClientRect(), x = e.clientX-r.left, y = e.clientY-r.top; let hit = null, best = 64;
  for(const t of g.things){ const d = Math.hypot(t.x-x,t.y-y); if(!t.dead && !t.drag && d < best){ best = d; hit = t; } }
  if(!hit) return;
  try { arena.setPointerCapture(e.pointerId); } catch {}
  hit.drag = { id:e.pointerId, x, y }; hit.fly = 0; hit.q.v += 2;
});
arena.addEventListener("pointermove", e => { const t = g.things.find(t => t.drag && t.drag.id === e.pointerId); if(!t) return; const r = arena.getBoundingClientRect(); t.drag.x = e.clientX-r.left; t.drag.y = e.clientY-r.top; });
const letGo = e => {
  const t = g.things.find(t => t.drag && t.drag.id === e.pointerId); if(!t) return; t.drag = null;
  if(e.type === "pointercancel") return;
  if(Math.abs(t.vx) > 130) send(t, Math.sign(t.vx) === Math.sign(ab.w/2-t.x));
};
arena.addEventListener("pointerup",letGo); arena.addEventListener("pointercancel",letGo);
function send(t,toOwl){ t.fly = toOwl ? 1 : -1; t.vx = (toOwl ? Math.sign(ab.w/2-t.x) : Math.sign(t.x-ab.w/2))*Math.max(Math.abs(t.vx),560); }
arena.addEventListener("keydown", e => {
  if(!g.on) return; const k = e.key.toLowerCase(), m = { arrowleft:[-1,true], arrowright:[1,true], a:[-1,false], d:[1,false] }[k]; if(!m) return;
  e.preventDefault(); const c = ab.w/2;
  const t = g.things.filter(t => !t.dead && !t.fly && t.mug === m[1] && Math.sign(t.x-c) === m[0]).sort((a,b) => Math.abs(a.x-c)-Math.abs(b.x-c))[0]; if(t) send(t,m[1]);
});
ticks.push(dt => {
  if(!ab.on) return;                                                              // scrolled away: the game waits for you
  const c = ab.w/2, cy = ab.h/2, reach = clamp(ab.w*.1,60,92), pace = S.game.speed*(N.isCalm() ? .75 : 1);
  if(g.on){
    g.left -= dt; g.awake -= dt*5.6*pace; g.next -= dt;
    const early = 1-g.left/S.game.seconds;
    if(g.next <= 0 && g.things.length < 9){ spawn(); g.next = rand(.62,.95)/pace*(1.1-early*.35); }
    let aim = null;
    for(const t of g.things){
      if(t.dead) continue; t.age += dt; const dx = c-t.x, dy = cy-t.y, d = Math.hypot(dx,dy);
      if(t.drag){ t.vx += ((t.drag.x-t.x)*620-t.vx*34)*Math.min(dt,.02); t.vy += ((t.drag.y-t.y)*620-t.vy*34)*Math.min(dt,.02); }
      else if(t.fly > 0){ const k = 1-Math.exp(-dt*9), v = Math.max(620,Math.abs(t.vx)); t.vx += (dx/d*v-t.vx)*k; t.vy += (dy/d*v-t.vy)*k; }
      else if(t.fly < 0){ t.vy *= .96; if(t.x < -80 || t.x > ab.w+80){ t.dead = true; continue; } }
      else if(t.mug){ const k = 1-Math.exp(-dt*4); t.vx += (-t.vx)*k; t.vy += ((t.hy+Math.sin(t.age*2+t.seed)*12-t.y)*2-t.vy)*k; if(t.age > 5.5/pace) t.dead = true; }
      else { const v = (ab.w*.055+26)*(1+early*.7)*pace, k = 1-Math.exp(-dt*3); t.vx += (dx/d*v-t.vx)*k; t.vy += (dy/d*v+Math.sin(t.age*3+t.seed)*10-t.vy)*k; if(!aim || d < aim.d) aim = { d, x:t.x+ab.x, y:t.y+ab.y-scrollY }; }
      t.x += t.vx*dt; t.y += t.vy*dt;
      if(Math.hypot(c-t.x,cy-t.y) < reach){
        t.dead = true; const X = ab.x+c, Y = ab.y+cy-scrollY;
        if(t.mug){ g.score++; g.awake = Math.min(100,g.awake+13); gOwl.show("happy",.8); gOwl.q.v += 3.4*power(); fluid.ripple(X,Y,.8*power()); fluid.stroke(X-60,Y,X+60,Y,0,-.5*power(),FINGERS[2],.35,1.4); Sound.note(4+g.score%5,.45,.6); }
        else { g.awake -= 20; gOwl.show("sleep",.9); gOwl.q.v -= 4*power(); Sound.note(0,.4); }
      }
    }
    gOwl.aim = aim; gOwl.rest(g.awake < 38 ? "drowsy" : "idle");
    put("#gtime",Math.max(0,Math.ceil(g.left))); put("#gscore",g.score);
    if(g.awake <= 0) endGame(true); else if(g.left <= 0) endGame(false);
  } else gOwl.aim = null;
  for(const t of g.things){
    if(t.dead){ t.s.to = 0; if(t.s.x < .06){ t.el.remove(); t.gone = true; continue; } }
    const s = Math.max(0,t.s.step(dt)), q = clamp(t.q.step(dt)+Math.min(.2,Math.hypot(t.vx,t.vy)*.0002),-.3,.3);
    t.el.style.transform = `translate3d(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px,0) rotate(${clamp(t.vx*.03,-24,24).toFixed(1)}deg) scale(${(s*(1+q)).toFixed(3)},${(s*(1-q)).toFixed(3)})`;
  }
  g.things = g.things.filter(t => !t.gone);
  g.bar.to = clamp(g.awake/100,0,1); $("#gawake").style.transform = `scaleX(${clamp(g.bar.step(dt),0,1).toFixed(3)})`; $(".meter").classList.toggle("low",g.awake < 38);
});

/* ---------- cards ---------- */
const deck = $("#deck"), db = track(deck);
let cards = [...deck.children].map(el => ({ el, x:new Spring(0,130,12), y:new Spring(0,130,12), r:new Spring(0,110,9), s:new Spring(1,130,12), drag:null, out:0 }));
function stack(){ cards.forEach((c,i) => { c.el.style.zIndex = 9-i; if(c.out) return; c.x.to = 0; c.y.to = i*17; c.r.to = [0,4,-5][i]; c.s.to = 1-i*.05; }); }
function flick(c,dir){ if(c.out) return; c.out = dir; c.drag = null; c.x.to = dir*Math.min(innerWidth*.72,480); c.r.to = dir*24; Sound.note(dir > 0 ? 6 : 3,.35); }
cards.forEach(c => {
  c.el.addEventListener("pointerdown", e => { if(e.button || cards[0] !== c || c.out) return; try { c.el.setPointerCapture(e.pointerId); } catch {} c.drag = { id:e.pointerId, x:e.clientX-c.x.x, y:e.clientY-c.y.x }; c.x.k = c.y.k = 520; c.x.c = c.y.c = 34; });
  c.el.addEventListener("pointermove", e => { if(!c.drag || c.drag.id !== e.pointerId) return; c.x.to = e.clientX-c.drag.x; c.y.to = (e.clientY-c.drag.y)*.6; c.r.to = c.x.to*.06; });
  const drop = e => { if(!c.drag || c.drag.id !== e.pointerId) return; c.drag = null; c.x.k = c.y.k = 130; c.x.c = c.y.c = 12;
    if(e.type === "pointerup" && (Math.abs(c.x.x) > 90 || Math.abs(c.x.v) > 500)) flick(c,Math.sign(Math.abs(c.x.v) > 200 ? c.x.v : c.x.x)); else stack(); };
  c.el.addEventListener("pointerup",drop); c.el.addEventListener("pointercancel",drop);
});
$("#nextcard").addEventListener("click", () => { const c = cards.find(c => !c.out); if(c && c === cards[0]) flick(c,1); });
stack();
ticks.push(dt => {
  if(!db.on) return;
  const c0 = cards[0];
  if(c0.out && Math.abs(c0.x.x) > Math.min(innerWidth*.72,480)*.8){ c0.out = 0; cards.push(cards.shift()); stack(); }
  for(const c of cards) c.el.style.transform = `translate3d(${c.x.step(dt).toFixed(1)}px,${c.y.step(dt).toFixed(1)}px,0) rotate(${c.r.step(dt).toFixed(2)}deg) scale(${c.s.step(dt).toFixed(3)})`;
});

/* ---------- disco: five taps on the owl ---------- */
const disco = { on:false, left:0, level:0, y:new Spring(-190,60,7), swing:new Spring(0,30,2), beat:0, taps:[] }, ball = $("#ball");
document.addEventListener("owltap", () => {
  const t = performance.now(); disco.taps = disco.taps.filter(x => t-x < 4000); disco.taps.push(t);
  if(disco.taps.length < S.disco.taps || disco.on) return;
  disco.taps = []; disco.on = true; disco.left = S.disco.seconds; disco.y.to = innerWidth < 760 ? 236 : 120; disco.swing.v = 40*power(); ball.style.visibility = "visible";
  setTimeout(() => N.speak("Disco mode! I've waited all night for this.","happy",S.disco.seconds),0);
});
ticks.push(dt => {
  if(!disco.on && disco.level < .01 && disco.y.x < -170){ if(ball.style.visibility !== "hidden") ball.style.visibility = "hidden"; return; }
  if(disco.on && (disco.left -= dt) <= 0){ disco.on = false; disco.y.to = -190; N.speak("Phew. My knees. I have very small knees.","wow",2); }
  disco.level += ((disco.on ? 1 : 0)-disco.level)*(1-Math.exp(-dt*2)); N.setDance(disco.level);
  const t = N.now()*.001, W = innerWidth, H = innerHeight;
  // Coloured light turns slowly around the page. Nothing flashes.
  for(let i=0;i<5;i++){ const a = t*.75+i*1.2566, x = W*(.5+.42*Math.cos(a)), y = H*(.5+.36*Math.sin(a)); fluid.stroke(x,y,x,y,-Math.sin(a)*.05*power(),Math.cos(a)*.05*power(),FINGERS[i%FINGERS.length],1.1*dt*disco.level,1.7); }
  if((disco.beat -= dt) <= 0 && disco.on){ disco.beat = .54; Sound.note([0,2,4,2,5,4,2,1][Math.floor(t/.54)%8],.35,.5); disco.swing.v += Math.sin(t*2)*8*power(); }
  ball.style.transform = `translate3d(0,${disco.y.step(dt).toFixed(1)}px,0) rotate(${disco.swing.step(dt).toFixed(2)}deg)`;
});

/* ---------- top bar: hides on the way down, returns on the way up ---------- */
const bar = $(".bar"); let was = scrollY;
addEventListener("scroll", () => { const y = scrollY; bar.classList.toggle("scrolled",y > 60); if(Math.abs(y-was) > 6){ bar.classList.toggle("away",y > was && y > 160 && !bar.contains(document.activeElement)); was = y; } }, { passive:true });
bar.addEventListener("focusin", () => bar.classList.remove("away"));

N.parts = { bubbles, g, cards:() => cards, disco, frame };
N.refresh();
})();
