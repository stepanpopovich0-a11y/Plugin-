function createRenderer(env) {
const W = 540, H = 960;
const OL = '#1c1b33';
const FONT = env.font;
let c = null, K = 1, data = null, bgCache = {}, characterLooks = {}, total = 0;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function line(x1, y1, x2, y2, w, col, ol = 3) {
  c.lineCap = 'round';
  c.strokeStyle = OL; c.lineWidth = w + ol * 2;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  c.strokeStyle = col; c.lineWidth = w;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}
function fillStroke(fill, lw = 3) {
  c.fillStyle = fill; c.fill();
  c.lineWidth = lw; c.strokeStyle = OL; c.lineJoin = 'round'; c.stroke();
}
function rrect(x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function circle(x, y, r, fill, lw = 3) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); fillStroke(fill, lw); }

/* ---------- background ---------- */
function drawBgOn(type, loc) {
  const o = env.createCanvas(W * 2, H * 2);
  const g = o.getContext("2d"); g.scale(2, 2);
  const storyTypes = ["street","apartment","house","alley","basement","castle","village","arena","locker-room","stadium","spaceship","station","alien-planet","forest","mountain","cave","restaurant","shop","hospital","factory","desert","snowy-town"];
  if (storyTypes.includes(type)) drawStoryLocation(g, type, loc || {}); else drawBgImpl(g, type);
  return o;
}
function drawAltBg(g, type) {
  const stroke = OL;
  const shape = (fn, fill, lw = 3) => { g.beginPath(); fn(); g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = stroke; g.lineJoin = 'round'; g.stroke(); };
  if (type === 'park') {
    const sky = g.createLinearGradient(0, 0, 0, 620); sky.addColorStop(0, '#67b9f4'); sky.addColorStop(1, '#d7f0ff'); g.fillStyle = sky; g.fillRect(0,0,W,H);
    g.fillStyle = '#8ed36b'; g.fillRect(0,570,W,390);
    shape(() => { g.moveTo(170,960); g.quadraticCurveTo(250,730,270,570); g.lineTo(370,570); g.quadraticCurveTo(360,760,500,960); }, '#d9c69b', 0);
    [[80,510],[450,500],[300,550]].forEach(([x,y],i)=>{ shape(()=>g.rect(x-9,y,18,115), '#815332'); shape(()=>g.arc(x,y-35,55,0,Math.PI*2), ['#3d9b61','#4cad69','#328653'][i]); });
    g.fillStyle='#fff'; g.beginPath(); g.arc(455,120,42,0,Math.PI*2); g.fill();
  } else if (type === 'interior' || type === 'school') {
    g.fillStyle = type === 'school' ? '#e9dfc9' : '#eadfcf'; g.fillRect(0,0,W,700); g.fillStyle='#9b795e'; g.fillRect(0,700,W,260);
    shape(()=>g.rect(28,85,180,210), '#9bd8f2'); g.strokeStyle='#fff'; g.lineWidth=8; g.beginPath(); g.moveTo(118,85);g.lineTo(118,295);g.moveTo(28,190);g.lineTo(208,190);g.stroke();
    if(type==='school') { shape(()=>g.rect(270,100,230,150), '#315b49'); g.fillStyle='#fff'; g.font=`bold 20px ${FONT}`; g.fillText('УРОК',340,180); }
    else { shape(()=>g.rect(280,110,210,150), '#b88b61'); shape(()=>g.rect(300,130,170,110), '#f2cfa0',2); }
    for(let i=0;i<3;i++){ shape(()=>g.rect(55+i*165,570,125,70), '#b87943'); g.fillStyle='#6b472f';g.fillRect(65+i*165,640,10,75);g.fillRect(160+i*165,640,10,75); }
  } else if (type === 'space') {
    const sky=g.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#090d2b');sky.addColorStop(1,'#30235f');g.fillStyle=sky;g.fillRect(0,0,W,H);
    const r=rng(29);g.fillStyle='#fff';for(let i=0;i<95;i++){g.globalAlpha=.35+r()*.65;g.beginPath();g.arc(r()*W,r()*H,1+r()*2,0,7);g.fill();}g.globalAlpha=1;
    shape(()=>g.arc(400,280,105,0,Math.PI*2),'#8c72c8');shape(()=>g.arc(400,280,82,0,Math.PI*2),'#b5a0e8',2);
    shape(()=>{g.ellipse(400,280,145,35,-.2,0,Math.PI*2)},'rgba(0,0,0,0)',7);g.strokeStyle='#e2d6ff';g.lineWidth=7;g.beginPath();g.ellipse(400,280,145,35,-.2,0,Math.PI*2);g.stroke();
    g.fillStyle='#38365d';g.fillRect(0,820,W,140);
  } else if (type === 'beach') {
    const sky=g.createLinearGradient(0,0,0,620);sky.addColorStop(0,'#5bb9f3');sky.addColorStop(1,'#c7efff');g.fillStyle=sky;g.fillRect(0,0,W,620);
    g.fillStyle='#f7d77f';g.fillRect(0,730,W,230);g.fillStyle='#2eacd0';g.fillRect(0,570,W,190);
    for(let i=0;i<4;i++){g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=5;g.beginPath();g.moveTo(0,590+i*42);g.quadraticCurveTo(130,570+i*42,260,590+i*42);g.quadraticCurveTo(410,610+i*42,540,590+i*42);g.stroke();}
    g.fillStyle='#fff1a8';g.beginPath();g.arc(440,135,48,0,7);g.fill();
  }
}

function drawStoryLocation(g, type, loc = {}) {
  const grad = g.createLinearGradient(0, 0, 0, H);
  const night = /night|dark|neon|ноч|тём|темн/i.test(loc.lighting || '');
  grad.addColorStop(0, night ? '#17213e' : '#82c7ee');
  grad.addColorStop(1, night ? '#4a416d' : '#f0dfc0');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const shape = (fn, fill, lw = 3) => { g.beginPath(); fn(); g.fillStyle = fill; g.fill(); if (lw) { g.lineWidth = lw; g.strokeStyle = OL; g.stroke(); } };
  const windowBox = (x,y,w,h) => { shape(()=>g.rect(x,y,w,h),'#9bdcf2',3); g.strokeStyle='#fff0c8';g.lineWidth=4;g.beginPath();g.moveTo(x+w/2,y);g.lineTo(x+w/2,y+h);g.moveTo(x,y+h/2);g.lineTo(x+w,y+h/2);g.stroke(); };
  const ground = (color='#756b68', y=690) => { g.fillStyle=color;g.fillRect(0,y,W,H-y);g.fillStyle='rgba(20,25,45,.18)';g.fillRect(0,y,W,8); };
  switch(type) {
    case 'street': case 'alley': case 'snowy-town': case 'village': case 'day': case 'night': case 'sunset': {
      const colors=['#d97961','#e7b45e','#8b83bd','#65a98b'];
      for(let i=0;i<5;i++){const x=i*118-18,h=250+(i%3)*55;shape(()=>g.rect(x,510-h,112,h),colors[i%4]);for(let yy=535-h;yy<490;yy+=55)for(let xx=x+20;xx<x+95;xx+=42)windowBox(xx,yy,24,32);}
      if(type==='alley'){shape(()=>{g.moveTo(0,960);g.lineTo(120,590);g.lineTo(420,590);g.lineTo(540,960);},'#4a4b61',0);shape(()=>g.rect(205,300,130,300),'#34364d');}
      else if(type==='snowy-town'){g.fillStyle='#fff';g.fillRect(0,690,W,270);for(let i=0;i<5;i++)shape(()=>{g.moveTo(i*120,520);g.lineTo(i*120+55,470);g.lineTo(i*120+110,520);},'#fff',0);}
      else if(type==='village'){for(let i=0;i<4;i++){const x=i*145+5;shape(()=>{g.moveTo(x,510);g.lineTo(x+65,440);g.lineTo(x+130,510);},'#a84e42');shape(()=>g.rect(x+10,510,110,150),'#e9c58d');windowBox(x+52,550,28,40);}}
      ground(type==='snowy-town'?'#e7edf1':'#4c5062',690);break;
    }
    case 'apartment': case 'house': case 'interior': case 'school': case 'restaurant': case 'shop': case 'hospital': case 'locker-room': {
      g.fillStyle=type==='hospital'?'#dce9e8':type==='school'?'#e7dfc9':'#eadfcf';g.fillRect(0,0,W,700);ground(type==='hospital'?'#a7c3c4':'#9b795e',700);
      windowBox(30,100,150,210);
      if(type==='school'){shape(()=>g.rect(245,95,250,155),'#315b49');g.fillStyle='#fff';g.font=`bold 24px ${FONT}`;g.fillText('КЛАСС',300,180);}
      else if(type==='hospital'){shape(()=>g.rect(260,100,220,75),'#fff');shape(()=>g.rect(345,112,48,50),'#d94e58',0);g.fillStyle='#fff';g.fillRect(362,118,14,38);g.fillRect(350,130,38,14);}
      else if(type==='shop'||type==='restaurant'){shape(()=>g.rect(250,110,250,180),'#b87943');shape(()=>g.rect(270,130,210,120),'#a6d9e8');shape(()=>g.rect(265,270,220,20),'#e6a94f');}
      else {shape(()=>g.rect(265,125,225,145),'#b88b61');shape(()=>g.rect(285,145,185,105),'#f2cfa0',2);}
      for(let i=0;i<3;i++){shape(()=>g.rect(35+i*170,570,125,68),type==='locker-room'?'#6c8190':'#b87943');g.fillStyle='#65472f';g.fillRect(48+i*170,638,10,70);g.fillRect(140+i*170,638,10,70);}
      break;
    }
    case 'basement': case 'factory': case 'cave': {
      g.fillStyle=type==='cave'?'#383b50':'#596071';g.fillRect(0,0,W,H);
      for(let i=0;i<6;i++){shape(()=>{g.moveTo(i*100-20,0);g.lineTo(i*100+10,0);g.lineTo(i*100+45,150+(i%2)*70);g.lineTo(i*100-25,210);},type==='cave'?'#24283d':'#777b85');}
      ground('#3b3d4c',720);
      for(let i=0;i<4;i++){g.fillStyle='#33394a';g.fillRect(35+i*130,260,70,380);g.fillStyle='#f0c66c';g.beginPath();g.arc(70+i*130,280,14,0,7);g.fill();}
      break;
    }
    case 'castle': case 'arena': case 'stadium': {
      g.fillStyle='#a9c8df';g.fillRect(0,0,W,H);shape(()=>g.rect(40,300,460,390),'#9a8c83');
      for(let i=0;i<5;i++){const x=55+i*95;shape(()=>{g.moveTo(x,300);g.lineTo(x+38,220);g.lineTo(x+76,300);},'#765c58');}
      if(type==='castle'){for(const x of [65,390]){shape(()=>g.rect(x,190,85,250),'#b5a28e');shape(()=>{g.moveTo(x-8,190);g.lineTo(x+42,110);g.lineTo(x+92,190);},'#7d5556');}}
      else {g.fillStyle='#dfb86c';g.fillRect(0,650,W,310);for(let i=0;i<6;i++){g.fillStyle=i%2?'#7b84a0':'#d7d9df';g.fillRect(i*95,340,65,160);}}
      ground('#6b6b78',700);break;
    }
    case 'forest': case 'mountain': case 'desert': {
      g.fillStyle=type==='desert'?'#f4c27c':'#9ed3e8';g.fillRect(0,0,W,H);
      if(type==='mountain'){for(let i=0;i<5;i++)shape(()=>{g.moveTo(i*135-40,680);g.lineTo(i*135+55,220+(i%2)*100);g.lineTo(i*135+150,680);},i%2?'#71869b':'#8798aa');}
      else if(type==='desert'){for(let i=0;i<4;i++){g.fillStyle=i%2?'#e5a65f':'#d99454';g.beginPath();g.ellipse(i*170,700,180,90,0,0,7);g.fill();}}
      else {for(let i=0;i<8;i++){const x=i*78-10;shape(()=>g.rect(x+25,510,22,220),'#805535');shape(()=>g.arc(x+36,480,65,0,7),'#34865a');}}
      ground(type==='desert'?'#d99b58':'#6c9b63',720);break;
    }
    case 'space': case 'spaceship': case 'station': case 'alien-planet': {
      g.fillStyle='#10142f';g.fillRect(0,0,W,H);const rr=rng(29);g.fillStyle='#fff';for(let i=0;i<100;i++){g.globalAlpha=.4+rr()*.6;g.fillRect(rr()*W,rr()*H,2,2);}g.globalAlpha=1;
      if(type==='alien-planet'){shape(()=>g.arc(405,330,145,0,7),'#b36bb2');shape(()=>g.arc(405,330,112,0,7),'#d58dbf');ground('#51405e',800);}
      else {shape(()=>g.rect(20,90,500,620),'#454b6c');for(let i=0;i<4;i++){shape(()=>g.rect(55+i*120,160,90,180),'#8ed7e5');shape(()=>g.rect(55+i*120,390,90,200),'#303650');}ground('#30354c',730);}
      break;
    }
    default: drawBgImpl(g, 'day'); return;
  }
  // Add authored set dressing as a consistent row of small illustrated set pieces.
  const props = Array.isArray(loc.props) ? loc.props.slice(0,6) : [];
  props.forEach((label,i)=>{
    const word=String(label).toLowerCase(), x=38+i*88, floor=H-110;
    g.save();
    // Recognisable procedural set pieces, placed consistently along the set.
    if (/стол|desk|table/.test(word)) { shape(()=>g.rect(x-23,floor-42,46,9),'#9a6542');g.fillStyle='#65472f';g.fillRect(x-19,floor-33,6,34);g.fillRect(x+13,floor-33,6,34); }
    else if (/стул|chair/.test(word)) { shape(()=>g.rect(x-14,floor-36,28,8),'#9a6542');g.fillStyle='#65472f';g.fillRect(x-12,floor-28,5,30);g.fillRect(x+7,floor-28,5,30);g.fillRect(x-14,floor-62,5,30); }
    else if (/диван|sofa/.test(word)) { shape(()=>g.roundRect(x-31,floor-42,62,34,8),'#6b78a5');shape(()=>g.rect(x-37,floor-19,74,14),'#52618c'); }
    else if (/двер|door/.test(word)) { shape(()=>g.rect(x-20,floor-92,40,92),'#815536');g.fillStyle='#f4ce73';g.beginPath();g.arc(x+12,floor-45,3,0,7);g.fill(); }
    else if (/окн|window/.test(word)) { shape(()=>g.rect(x-27,floor-90,54,60),'#9bdcf2');g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.moveTo(x,floor-90);g.lineTo(x,floor-30);g.moveTo(x-27,floor-60);g.lineTo(x+27,floor-60);g.stroke(); }
    else if (/ламп|фонар|lamp|lantern/.test(word)) { g.strokeStyle='#40364a';g.lineWidth=5;g.beginPath();g.moveTo(x,floor);g.lineTo(x,floor-74);g.stroke();shape(()=>g.arc(x,floor-80,13,0,7),'#ffe28a',2); }
    else if (/ящик|короб|crate|box/.test(word)) { shape(()=>g.rect(x-24,floor-42,48,42),'#a87545');g.strokeStyle='#68472f';g.lineWidth=3;g.beginPath();g.moveTo(x-24,floor-42);g.lineTo(x+24,floor);g.moveTo(x+24,floor-42);g.lineTo(x-24,floor);g.stroke(); }
    else if (/дерев|tree/.test(word)) { g.fillStyle='#805535';g.fillRect(x-6,floor-52,12,52);shape(()=>g.arc(x,floor-62,27,0,7),'#34865a'); }
    else if (/книг|полк|shelf|book/.test(word)) { shape(()=>g.rect(x-27,floor-70,54,7),'#815536');g.fillStyle='#e65d59';g.fillRect(x-22,floor-92,10,22);g.fillStyle='#e6bd52';g.fillRect(x-8,floor-88,10,18);g.fillStyle='#5e91c7';g.fillRect(x+6,floor-94,12,24); }
    else if (/компьют|монитор|computer|screen/.test(word)) { shape(()=>g.roundRect(x-27,floor-82,54,38,5),'#343b56');g.fillStyle='#8bd5e8';g.fillRect(x-22,floor-77,44,28);g.fillStyle='#343b56';g.fillRect(x-3,floor-44,6,12);g.fillRect(x-14,floor-33,28,4); }
    else if (/машин|car|автобус|bus/.test(word)) { shape(()=>{g.moveTo(x-34,floor-12);g.lineTo(x-27,floor-34);g.lineTo(x+20,floor-34);g.lineTo(x+34,floor-12);},'#e27b45');g.fillStyle='#9bdcf2';g.fillRect(x-19,floor-30,15,12);g.fillRect(x+1,floor-30,15,12);g.fillStyle='#25263d';g.beginPath();g.arc(x-20,floor-10,7,0,7);g.arc(x+21,floor-10,7,0,7);g.fill(); }
    else if (/колон|column/.test(word)) { shape(()=>g.rect(x-13,floor-110,26,110),'#c4b8a5');shape(()=>g.rect(x-22,floor-112,44,8),'#e0d2bd'); }
    else { shape(()=>g.roundRect(x-23,floor-35,46,30,6),'#b88b61'); }
    g.restore();
  });
  if(loc.weather && /дожд|rain/i.test(loc.weather)){
    g.strokeStyle='rgba(210,230,255,.55)';g.lineWidth=2;for(let i=0;i<85;i++){const x=(i*67)%W,y=(i*113)%H;g.beginPath();g.moveTo(x,y);g.lineTo(x-10,y+30);g.stroke();}
  } else if(loc.weather && /снег|snow/i.test(loc.weather)){
    g.fillStyle='rgba(255,255,255,.8)';for(let i=0;i<70;i++){g.beginPath();g.arc((i*73)%W,(i*137)%H,2+(i%3),0,7);g.fill();}
  }
  if(loc.lighting && /неон|neon/i.test(loc.lighting)){g.fillStyle='rgba(210,90,255,.12)';g.fillRect(0,0,W,H);}
}

function drawBgImpl(g, type) {
  if (['park','interior','space','beach','school'].includes(type)) { drawAltBg(g,type); return; }
  const night = type === 'night', sunset = type === 'sunset';
  const sky = g.createLinearGradient(0, 0, 0, 600);
  if (night) { sky.addColorStop(0, '#171d4a'); sky.addColorStop(1, '#3d4c8f'); }
  else if (sunset) { sky.addColorStop(0, '#ff8a5c'); sky.addColorStop(1, '#ffd9a0'); }
  else { sky.addColorStop(0, '#3f96e8'); sky.addColorStop(1, '#c4e6ff'); }
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  if (night) { g.fillStyle = '#fff'; const r0 = rng(7); for (let i = 0; i < 40; i++) { g.globalAlpha = .4 + r0() * .6; g.fillRect(r0() * W, r0() * 300, 2, 2); } g.globalAlpha = 1; g.fillStyle = '#fff6c9'; g.beginPath(); g.arc(440, 250, 26, 0, 7); g.fill(); }
  else {
    g.fillStyle = 'rgba(255,255,255,.9)';
    [[90, 260, 1], [380, 300, .8], [250, 220, .6]].forEach(([x, y, s]) => {
      g.beginPath(); g.ellipse(x, y, 60 * s, 20 * s, 0, 0, 7); g.ellipse(x + 38 * s, y - 12 * s, 40 * s, 22 * s, 0, 0, 7); g.ellipse(x - 34 * s, y - 8 * s, 34 * s, 18 * s, 0, 0, 7); g.fill();
    });
  }
  const pal = ['#e0735b', '#f0b24a', '#9b7fd0', '#5fb98a', '#6aa8d8'];
  const r = rng(11), blds = [];
  let x = -20, i = 0;
  while (x < W + 10) { const w = 92 + Math.floor(r() * 36), h = 200 + Math.floor(r() * 140); blds.push({ x, w, h, col: pal[i % pal.length], i }); x += w + 4; i++; }
  const base = 560;
  const ol = (fn, fill, lw = 3) => { g.beginPath(); fn(); g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = OL; g.lineJoin = 'round'; g.stroke(); };
  blds.forEach((b) => {
    ol(() => g.rect(b.x, base - b.h, b.w, b.h), b.col);
    ol(() => g.rect(b.x - 4, base - b.h - 8, b.w + 8, 10), '#2b2a4a', 3);
    if (b.i === 1 || b.i === 4) {
      const tx = b.x + b.w / 2;
      ol(() => { g.moveTo(tx - 16, base - b.h - 8); g.lineTo(tx - 12, base - b.h - 34); g.lineTo(tx + 12, base - b.h - 34); g.lineTo(tx + 16, base - b.h - 8); }, '#7a4b2a', 3);
      ol(() => g.rect(tx - 20, base - b.h - 72, 40, 40), '#9a6034', 3);
    }
  });
  if (night) { g.fillStyle = 'rgba(14,18,52,.5)'; g.fillRect(0, 0, W, base); }
  blds.forEach((b) => {
    const cols = b.w > 110 ? 3 : 2, ww = 18, gap = 12, hh = 26;
    const sx = b.x + (b.w - (cols * ww + (cols - 1) * gap)) / 2;
    for (let ry = 0; ry < Math.floor((b.h - 30) / 46); ry++) for (let cx = 0; cx < cols; cx++) {
      const lit = night ? r() < .75 : r() < .45;
      g.beginPath(); g.rect(sx + cx * (ww + gap), base - b.h + 22 + ry * 46, ww, hh);
      g.fillStyle = lit ? '#ffe27a' : (night ? '#2a3260' : '#4a5a9a'); g.fill(); g.lineWidth = 2.5; g.strokeStyle = OL; g.stroke();
    }
  });
  const signs = (data && data.signs) || ['КОФЕ', 'КНИГИ', 'ПЕКАРНЯ'];
  const sw = W / 3;
  signs.slice(0, 3).forEach((s, k) => {
    const sx = k * sw;
    ol(() => g.rect(sx + 4, base, sw - 8, 100), night ? '#4b4668' : '#f2eadb');
    ol(() => g.rect(sx + 18, base + 38, sw - 36, 58), night ? '#ffe8a0' : '#bfe6ff');
    for (let q = 0; q < 6; q++) { g.beginPath(); g.rect(sx + 4 + q * ((sw - 8) / 6), base, (sw - 8) / 6, 30); g.fillStyle = q % 2 ? '#fff' : ['#e4405f', '#3f7be0', '#f0b24a'][k % 3]; g.fill(); g.lineWidth = 2.5; g.strokeStyle = OL; g.stroke(); }
    ol(() => { g.roundRect ? g.roundRect(sx + 30, base - 34, sw - 60, 30, 8) : g.rect(sx + 30, base - 34, sw - 60, 30); }, '#1c1b33', 3);
    g.fillStyle = '#fff'; g.font = `900 15px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, sx + sw / 2, base - 19);
  });
  ol(() => g.rect(-5, 660, W + 10, 140), night ? '#58567a' : '#cfcde2');
  g.strokeStyle = 'rgba(28,27,51,.35)'; g.lineWidth = 2;
  for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(k * 70, 660); g.lineTo(k * 70 - 20, 800); g.stroke(); }
  g.fillStyle = night ? '#2f2e4a' : '#464660'; g.fillRect(0, 800, W, H - 800);
  g.fillStyle = OL; g.fillRect(0, 798, W, 4);
  g.fillStyle = '#fff'; for (let k = 0; k < 6; k++) g.fillRect(k * 100 + 10, 880, 56, 8);
  if (night) { g.fillStyle = 'rgba(14,18,52,.3)'; g.fillRect(0, 560, W, H - 560); }
}
function bg(type, loc) { type = type || 'day'; const key = type + ':' + JSON.stringify(loc || {}); if (!bgCache[key]) bgCache[key] = drawBgOn(type, loc); return bgCache[key]; }

/* ---------- props & people ---------- */
function car(cx, bottom, u, col = '#ef7d33') {
  c.save(); c.translate(cx, bottom);
  c.beginPath(); c.moveTo(-46 * u, -6 * u); c.lineTo(-46 * u, -16 * u); c.lineTo(-30 * u, -20 * u); c.lineTo(-18 * u, -33 * u); c.lineTo(18 * u, -33 * u); c.lineTo(32 * u, -20 * u); c.lineTo(46 * u, -16 * u); c.lineTo(46 * u, -6 * u); c.closePath(); fillStroke(col, 3);
  c.beginPath(); c.moveTo(-15 * u, -20 * u); c.lineTo(-8 * u, -30 * u); c.lineTo(-1 * u, -30 * u); c.lineTo(-1 * u, -20 * u); c.closePath(); fillStroke('#bfe6ff', 2.5);
  c.beginPath(); c.moveTo(3 * u, -20 * u); c.lineTo(3 * u, -30 * u); c.lineTo(14 * u, -30 * u); c.lineTo(24 * u, -20 * u); c.closePath(); fillStroke('#bfe6ff', 2.5);
  circle(-28 * u, -6 * u, 9 * u, '#2b2a4a'); circle(-28 * u, -6 * u, 3.5 * u, '#cfcde2', 2);
  circle(28 * u, -6 * u, 9 * u, '#2b2a4a'); circle(28 * u, -6 * u, 3.5 * u, '#cfcde2', 2);
  c.restore();
}
const SHIRTS = ['#2fb36f', '#8a5cd6', '#f5b82e', '#3b8be0', '#e4405f'];
const SKINS = ['#d9a073', '#f2c29b', '#8a5a3c', '#e6b48a', '#a56b46'];
const HAIRS = ['#2a1d17', '#d88a3a', '#1c1b33', '#8a8a96', '#6b3d22'];

function person(a, i, t) {
  const hero = a.kind === 'hero';
  const h = (hero ? 340 : 240) * (a.scale || 1), u = h / 100;
  let x = (a.x ?? 50) / 100 * W, y = (a.y ?? (hero ? 84 : 82)) / 100 * H;
  if (a.enter) {
    const p = easeOut(t / 0.7);
    if (a.enter === 'left') x -= (1 - p) * W * 0.7;
    if (a.enter === 'right') x += (1 - p) * W * 0.7;
    if (a.enter === 'top') y -= (1 - p) * H * 0.6;
  }
  const pose = a.pose || 'idle', mood = a.mood || 'happy';
  const shirt = a.color || (hero ? '#2f5fd8' : SHIRTS[i % SHIRTS.length]);
  const pants = a.pants || (hero ? '#2a3f9c' : '#26324a');
  const skin = a.skin || (hero ? '#f2c29b' : SKINS[i % SKINS.length]), hair = a.hair || (hero ? '#3b2a22' : HAIRS[i % HAIRS.length]);
  const bob = (pose === 'cheer' || a.bob) ? Math.sin(t * 8 + i) * 1.4 * u : Math.sin(t * 2 + i) * 0.5 * u;
  const lift = a.fly ? -(30 + Math.sin(t * 3 + i) * 6) * u : 0;
  c.save(); c.translate(x, y + lift);
  if (a.flip) c.scale(-1, 1);
  c.beginPath(); c.ellipse(0, -lift, 18 * u, 3 * u, 0, 0, 7); c.fillStyle = 'rgba(0,0,0,.18)'; c.fill();
  c.translate(0, bob * 0.5);
  if (a.cape) {
    const sw = Math.sin(t * 4 + i) * 5 * u, capeCol = a.capeColor || (hero ? '#d8222f' : ['#2fb36f', '#f5b82e', '#8a5cd6', '#3b8be0'][i % 4]);
    c.beginPath(); c.moveTo(-12 * u, -73 * u); c.lineTo(12 * u, -73 * u); c.lineTo(26 * u + sw, -12 * u); c.lineTo(8 * u + sw, -6 * u); c.lineTo(-18 * u + sw, -12 * u); c.closePath(); fillStroke(capeCol, 3);
  }
  const L = Math.sin(t * 8 + i * 2) * 1.5 * u;
  line(-6 * u, -45 * u, -8 * u, -3 * u, 9 * u, pants); line(6 * u, -45 * u, 8 * u, -3 * u, 9 * u, pants);
  const shoe = a.shoesColor || (hero ? '#c8283a' : '#2b2a4a');
  c.beginPath(); c.ellipse(-9 * u, -1 * u, 8 * u, 4 * u, 0, 0, 7); fillStroke(shoe, 3);
  c.beginPath(); c.ellipse(9 * u, -1 * u, 8 * u, 4 * u, 0, 0, 7); fillStroke(shoe, 3);
  rrect(-13 * u, -74 * u, 26 * u, 32 * u, 6 * u); fillStroke(shirt, 3);
  if (hero && a.emblem !== false) {
    c.beginPath(); c.rect(-13 * u, -47 * u, 26 * u, 5 * u); fillStroke('#ffc928', 2.5);
    c.beginPath(); c.moveTo(-9 * u, -70 * u); c.lineTo(9 * u, -70 * u); c.lineTo(9 * u, -62 * u); c.lineTo(0, -53 * u); c.lineTo(-9 * u, -62 * u); c.closePath(); fillStroke('#ffc928', 2.5);
    c.fillStyle = '#d8222f'; c.font = `900 ${11 * u}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('M', 0, -62 * u);
  }
  let hl, hr;
  if (pose === 'cheer') { hl = [-23 * u, -100 * u + Math.sin(t * 8) * 3 * u]; hr = [23 * u, -100 * u + Math.sin(t * 8 + 1.5) * 3 * u]; }
  else if (pose === 'shock') { hl = [-20 * u, -62 * u]; hr = [20 * u, -62 * u]; }
  else if (pose === 'lift') { hl = [-21 * u, -106 * u]; hr = [21 * u, -106 * u]; }
  else if (pose === 'point') { hl = [-17 * u, -44 * u]; hr = [34 * u, -72 * u + Math.sin(t * 6) * 2 * u]; }
  else if (pose === 'flex') { hl = [-30 * u, -86 * u]; hr = [30 * u, -86 * u]; }
  else { hl = [-17 * u, -44 * u + L]; hr = [17 * u, -44 * u - L]; }
  line(-12 * u, -70 * u, hl[0], hl[1], 7 * u, shirt); line(12 * u, -70 * u, hr[0], hr[1], 7 * u, shirt);
  circle(hl[0], hl[1], 4.6 * u, skin, 2.5); circle(hr[0], hr[1], 4.6 * u, skin, 2.5);
  if (a.holding === 'car') car(0, -104 * u + Math.sin(t * 8) * 0.6 * u, u * 1.05);
  c.beginPath(); c.arc(0, -87 * u, 11.5 * u, 0, 7); fillStroke(skin, 3);
  c.beginPath(); c.arc(0, -89 * u, 12.6 * u, Math.PI, 0); c.closePath(); fillStroke(hair, 3);
  circle(6 * u, -101 * u, 5.5 * u, hair, 3);
  const eye = (ex) => { circle(ex, -88 * u, 3.4 * u, '#fff', 2); circle(ex + 0.5 * u, -88 * u, 1.5 * u, OL, 1); };
  if (mood === 'joy') { c.strokeStyle = OL; c.lineWidth = 2.5; c.lineCap = 'round';[-4.8, 4.8].forEach((ex) => { c.beginPath(); c.arc(ex * u, -87 * u, 2.8 * u, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }); }
  else { eye(-4.8 * u); eye(4.8 * u); }
  c.strokeStyle = OL; c.lineWidth = 2.5; c.lineCap = 'round';
  if (mood === 'shock') { c.beginPath(); c.ellipse(0, -80 * u, 2.6 * u, 3.6 * u, 0, 0, 7); c.fillStyle = '#7a1f2b'; c.fill(); c.stroke(); }
  else if (mood === 'sad') { c.beginPath(); c.arc(0, -77 * u, 4 * u, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
  else if (mood === 'angry') { c.beginPath(); c.moveTo(-8 * u, -94 * u); c.lineTo(-2 * u, -91 * u); c.moveTo(8 * u, -94 * u); c.lineTo(2 * u, -91 * u); c.stroke(); c.beginPath(); c.moveTo(-3 * u, -79 * u); c.lineTo(3 * u, -79 * u); c.stroke(); }
  else { c.beginPath(); c.arc(0, -83 * u, 4.5 * u, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
  c.restore();
}

function resolveActor(a) {
  if (!a.characterId) return a;
  const profile = (data?.characters || []).find((ch) => ch.id === a.characterId) || {};
  const locked = characterLooks[a.characterId] || {};
  const out = { ...a };
  for (const key of ['color','pants','skin','hair','cape','capeColor','shoesColor','emblem']) {
    if (profile[key] !== undefined) out[key] = profile[key];
    else if (locked[key] !== undefined) out[key] = locked[key];
  }
  return out;
}
function drawActor(a, i, t) {
  a = resolveActor(a);
  if (a.kind === 'car') { const x = (a.x ?? 50) / 100 * W, y = (a.y ?? 82) / 100 * H; car(x, y, (a.scale || 1) * 3.2, a.color); }
  else person(a, i, t);
}

/* ---------- overlays ---------- */
function fitText(txt, size, maxW, weight = 900) {
  let s = size; c.font = `${weight} ${s}px ${FONT}`;
  while (c.measureText(txt).width > maxW && s > 14) { s -= 1; c.font = `${weight} ${s}px ${FONT}`; }
  return s;
}
function outlined(txt, x, y, fill, lw) { c.lineJoin = 'round'; c.strokeStyle = OL; c.lineWidth = lw; c.strokeText(txt, x, y); c.fillStyle = fill; c.fillText(txt, x, y); }
function headline(s, t) {
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (s.headline) {
    const pop = 1 + (1 - easeOut(t / 0.35)) * 0.35, a = clamp(t / 0.2);
    c.save(); c.globalAlpha = a; c.translate(W / 2, 78); c.scale(pop, pop);
    fitText(s.headline.toUpperCase(), 50, W - 50); outlined(s.headline.toUpperCase(), 0, 0, '#ffc928', 9); c.restore();
  }
  if (s.subtitle) { c.save(); c.globalAlpha = clamp((t - 0.15) / 0.25); fitText(s.subtitle, 25, W - 60, 800); outlined(s.subtitle, W / 2, 128, '#fff', 7); c.restore(); }
}
function meter(s, t, dur) {
  if (!s.meter) return;
  const m = s.meter, v = Math.round((m.from ?? 100) + ((m.to ?? m.from ?? 100) - (m.from ?? 100)) * clamp(t / dur));
  c.save(); rrect(28, 152, W - 56, 38, 14); c.fillStyle = '#1c1b33'; c.fill();
  c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `800 13px ${FONT}`; c.fillText(m.label || '', 44, 164);
  c.textAlign = 'right'; c.fillText(v + '%', W - 44, 164);
  rrect(44, 175, W - 88, 8, 4); c.fillStyle = '#3a3960'; c.fill();
  rrect(44, 175, Math.max(8, (W - 88) * v / 100), 8, 4); c.fillStyle = '#3ddc97'; c.fill();
  c.restore();
}
function caption(s, t) {
  if (!s.caption) return;
  const pop = 0.8 + 0.2 * easeOut((t - 0.3) / 0.3);
  c.save(); c.globalAlpha = clamp((t - 0.3) / 0.2); c.translate(W / 2, H - 70); c.scale(pop, pop);
  const sz = fitText(s.caption.toUpperCase(), 32, W - 110), w = c.measureText(s.caption.toUpperCase()).width + 44;
  rrect(-w / 2, -30, w, 60, 30); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = OL; c.stroke();
  c.fillStyle = OL; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.caption.toUpperCase(), 0, 2); c.restore();
}
function confetti(t) {
  const r = rng(5), cols = ['#ffc928', '#e4405f', '#3f7be0', '#3ddc97', '#fff', '#8a5cd6'];
  for (let i = 0; i < 70; i++) {
    const x0 = r() * W, sp = 90 + r() * 140, ph = r() * H, rot = r() * 6, sz = 5 + r() * 6, col = cols[i % cols.length], sw = r() * 2;
    const y = ((ph + t * sp) % (H + 40)) - 20, x = x0 + Math.sin(t * 2 + sw * 5) * 14;
    c.save(); c.translate(x, y); c.rotate(rot + t * 4); c.fillStyle = col; c.fillRect(-sz / 2, -sz / 4, sz, sz / 2); c.restore();
  }
}
function weatherEffects(loc, t) {
  if (!loc?.weather) return;
  const w = loc.weather.toLowerCase();
  if (/дожд|rain/.test(w)) {
    c.save(); c.strokeStyle = 'rgba(220,235,255,.55)'; c.lineWidth = 2;
    for (let i=0;i<95;i++) { const x=(i*67 + Math.sin(t*2+i)*12)%W, y=(i*113 + t*(260+(i%5)*30))%(H+40)-20; c.beginPath(); c.moveTo(x,y); c.lineTo(x-9,y+24); c.stroke(); }
    c.restore();
  } else if (/снег|snow/.test(w)) {
    c.save(); c.fillStyle='rgba(255,255,255,.85)';
    for(let i=0;i<65;i++){const x=(i*73+Math.sin(t+i)*16)%W,y=(i*137+t*(25+i%4*10))%(H+20)-10;c.beginPath();c.arc(x,y,2+(i%3),0,Math.PI*2);c.fill();}
    c.restore();
  } else if (/туман|fog/.test(w)) {
    c.save(); c.fillStyle='rgba(230,235,245,.13)'; for(let i=0;i<4;i++){c.beginPath();c.ellipse((i*170+t*9)%650-50,560+i*75,150,28,0,0,Math.PI*2);c.fill();} c.restore();
  }
  if (loc.lighting && /неон|neon/i.test(loc.lighting)) { c.save(); c.fillStyle='rgba(190,90,255,.07)'; c.fillRect(0,0,W,H); c.restore(); }
}

function rays(t) {
  c.save(); c.translate(W / 2, 560); c.rotate(t * 0.15); c.fillStyle = 'rgba(255,255,255,.22)';
  for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(-40, -900); c.lineTo(40, -900); c.closePath(); c.fill(); }
  c.restore();
}

function drawCrowd(t, count = 12) {
  // Deterministic crowd: varied silhouettes, clothes and independent walk/bob phases.
  const palette = ['#e35e55','#4d8ecb','#e5b64e','#5aaf83','#9167b8','#d58a55','#7b8799'];
  for (let i=0;i<count;i++) {
    const col = palette[i % palette.length];
    const x = ((i * 53 + 18) % 600) - 25;
    const y = 82 + (i % 3) * 3;
    const phase = i * 1.71;
    person({kind:'person',x:x/W*100,y,scale:0.48+(i%4)*0.07,color:col,pose:'idle',mood:i%5===0?'shock':'happy',hair:['#211a19','#9b633c','#252b39','#d5a34b'][i%4]}, 20+i, t + phase);
  }
}
function drawSceneEffects(effects, t) {
  if (!Array.isArray(effects)) return;
  if (effects.includes('rain')) weatherEffects({weather:'rain'}, t);
  if (effects.includes('snow')) weatherEffects({weather:'snow'}, t);
  if (effects.includes('fog')) weatherEffects({weather:'fog'}, t);
  if (effects.includes('spotlight')) {
    c.save(); c.globalCompositeOperation='screen';
    const grad=c.createRadialGradient(W/2,360,10,W/2,430,440);
    grad.addColorStop(0,'rgba(255,245,190,.25)'); grad.addColorStop(1,'rgba(255,245,190,0)');
    c.fillStyle=grad;c.fillRect(0,0,W,H);c.restore();
  }
  if (effects.includes('lightning')) {
    const pulse = Math.max(0, 1 - Math.abs(((t*1.7)%2)-0.12)/0.12);
    if (pulse > 0) { c.save(); c.fillStyle=`rgba(225,238,255,${pulse*.32})`; c.fillRect(0,0,W,H); c.restore(); }
  }
  if (effects.includes('dust')) {
    c.save(); c.fillStyle='rgba(255,235,190,.45)';
    for(let i=0;i<36;i++){const x=(i*97+t*(8+i%4*4))%W,y=(i*139+Math.sin(t+i)*12)%H;c.beginPath();c.arc(x,y,1+(i%3)*.6,0,Math.PI*2);c.fill();}
    c.restore();
  }
}

/* ---------- timeline ---------- */
function cameraValues(s, t, dur) {
  const cam = s.camera || {}, p = clamp(t / Math.max(.1, dur));
  let zoom = cam.zoom ?? 1, panX = cam.panX ?? 0, panY = cam.panY ?? 0;
  if (cam.motion === 'push-in') zoom *= 1 + .16 * easeOut(p);
  if (cam.motion === 'pull-out') zoom *= 1.16 - .16 * easeOut(p);
  if (cam.motion === 'pan-left') panX -= 70 * easeOut(p);
  if (cam.motion === 'pan-right') panX += 70 * easeOut(p);
  if (cam.motion === 'shake') { panX += Math.sin(t * 34) * 7; panY += Math.cos(t * 29) * 5; }
  return { zoom, panX, panY };
}
function frame(T) {
  if (!data) return;
  let acc = 0, s = data.scenes[data.scenes.length - 1], t = 0, dur = s.duration || 4;
  for (const sc of data.scenes) { const d = sc.duration || 4; if (T < acc + d) { s = sc; t = T - acc; dur = d; break; } acc += d; t = d; dur = d; }
  c.setTransform(K, 0, 0, K, 0, 0);
  const cam = cameraValues(s, t, dur);
  c.save();
  c.translate(W / 2 + cam.panX, H / 2 + cam.panY);
  c.scale(cam.zoom, cam.zoom);
  c.translate(-W / 2, -H / 2);
  const settingType = s.location?.type || s.background;
  c.save();
  if ((s.effects || []).includes("parallax")) {
    // Background plane drifts independently from the foreground characters.
    c.translate(Math.sin(t * 0.55) * 9, Math.cos(t * 0.37) * 4);
  }
  c.drawImage(bg(settingType, s.location), 0, 0, W, H);
  c.restore();
  if (s.rays) rays(t);
  if ((s.effects || []).includes("crowd")) drawCrowd(t, 14);
  const acts = (s.actors || []).map((a, i) => ({ a, i })).sort((p, q) => ((p.a.y ?? 82) - (q.a.y ?? 82)) || (p.i - q.i));
  acts.forEach(({ a, i }) => drawActor(a, i, t));
  weatherEffects(s.location, t);
  drawSceneEffects((s.effects || []).filter((e) => e !== "crowd"), t);
  if (s.confetti || (s.effects || []).includes("confetti")) confetti(t);
  c.restore();
  headline(s, t); meter(s, t, dur); caption(s, t);
  const fade = 1 - clamp(t / 0.25);
  if (fade > 0) { c.fillStyle = `rgba(10,10,25,${fade * 0.8})`; c.fillRect(0, 0, W, H); }
}

function setData(d) {
  data = d; bgCache = {}; characterLooks = {};
  // Capture the first explicitly supplied look for each character as a fallback lock.
  for (const scene of (d.scenes || [])) for (const actor of (scene.actors || [])) {
    if (!actor.characterId) continue;
    const look = characterLooks[actor.characterId] || (characterLooks[actor.characterId] = {});
    for (const key of ['color','pants','skin','hair','cape','capeColor','shoesColor','emblem'])
      if (look[key] === undefined && actor[key] !== undefined) look[key] = actor[key];
  }
  total = d.scenes.reduce((s, x) => s + (x.duration || 4), 0);
  return total;
}
function draw(ctx, T, scale) { c = ctx; K = scale || 1; frame(T); }
return { setData, draw, total: () => total, W, H };
}
if (typeof module !== 'undefined') module.exports = { createRenderer };
