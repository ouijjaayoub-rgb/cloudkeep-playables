// Asset slots. Empty slots use the built-in artwork and music.
// Music is also stored as a script so it loads when index.html is opened from disk
const ASSETS={images:{day:'assets/images/day.jpg',sunset:'assets/images/sunset.jpg',night:'assets/images/night.jpg',block1:'assets/images/block1.webp',block2:'assets/images/block2.webp',block3:'assets/images/block3.webp',cloud:'assets/images/cloud.webp',crystal:'assets/images/crystal.webp',star:'assets/images/star.webp',isle1:'assets/images/isle1.webp',isle2:'assets/images/isle2.webp',isle3:'assets/images/isle3.webp'},music:window.CLOUDKEEP_MUSIC||''};

// Playables SDK: active only inside YouTube. Elsewhere the game uses browser APIs.
const YT=window.ytgame&&window.ytgame.IN_PLAYABLES_ENV?window.ytgame:null;
const logError=()=>{try{YT&&YT.health.logError()}catch(e){}};
let audioAllowed=true,sysPaused=false,loaded=false,raf=0,overTick=null,saved=0,off=0,VW=400;

const $=id=>document.getElementById(id),cv=$('c'),g=cv.getContext('2d');
const W=400,BH=36,COLORS=['#ff6f7d','#ffc857','#4fd1b5','#8c8cff','#ff9a5a'];
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const img={};let H=700,state='load',stack=[],cur,debris=[],parts=[],texts=[],score=0,combo=0,perfects=0,cam=0,shake=0,t=0,best=0;
function parseBest(s){try{const n=Number(JSON.parse(s).best);return Number.isSafeInteger(n)&&n>0?n:0}catch(e){return 0}}
async function load(){
 try{
  if(YT){const data=await YT.game.loadData();saved=parseBest(data)}
  else saved=parseBest(localStorage.getItem('cloudkeep-save'))||Number(localStorage.getItem('cloudkeep-best'))||0;
  loaded=true;best=Math.max(best,saved)
 }catch(e){logError()}
}
// Never save before a successful load, so existing progress is not overwritten
async function save(){
 if(!loaded)await load();
 if(!loaded||best<=saved)return;
 const value=best,data=JSON.stringify({v:1,best:value});
 try{
  if(YT){await YT.game.saveData(data);await YT.engagement.sendScore({value})}
  else localStorage.setItem('cloudkeep-save',data);
  saved=value
 }catch(e){logError()}
}
const stars=Array.from({length:70},()=>({x:Math.random()*W,y:Math.random()*1000,r:Math.random()*1.8+.4}));

function resize(){
 const r=cv.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);if(!r.width||!r.height)return;
 cv.width=r.width*d;cv.height=r.height*d;
 const k=Math.min(r.width/W,r.height/700);VW=r.width/k;H=r.height/k;off=(VW-W)/2;
 g.setTransform(k*d,0,0,k*d,off*k*d,0)
}
addEventListener('resize',resize);

// Audio
let ac,master,musicBus,muted=false,musicOn=false;
function audio(){
 if(!ac){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;ac=new A();master=ac.createGain();master.connect(ac.destination);master.gain.value=muted?0:1;musicBus=ac.createGain();musicBus.gain.value=.45;musicBus.connect(master)}
 syncAudio();
 if(!musicOn){musicOn=true;startMusic()}
}
function tone(f,dur,type='sine',vol=.2,when=0,slide=0,out=master){
 if(!ac)return;const s=ac.currentTime+when,o=ac.createOscillator(),v=ac.createGain();
 o.type=type;o.frequency.setValueAtTime(f,s);if(slide)o.frequency.exponentialRampToValueAtTime(slide,s+dur);
 v.gain.setValueAtTime(.0001,s);v.gain.exponentialRampToValueAtTime(vol,s+.01);v.gain.exponentialRampToValueAtTime(.0001,s+dur);
 o.connect(v).connect(out);o.start(s);o.stop(s+dur+.02)
}
// Trim silent edges, then blend the ending into the opening so the loop has no gap
function seamless(b){
 const r=b.sampleRate,a=Math.round(.075*r),z=Math.min(b.length,Math.round(104.74*r)),x=Math.round(2*r),n=z-a-x,o=ac.createBuffer(b.numberOfChannels,n,r);
 for(let c=0;c<b.numberOfChannels;c++){const s=b.getChannelData(c),d=o.getChannelData(c);d.set(s.subarray(a,a+n));
  for(let i=0;i<x;i++){const p=i/x*Math.PI/2;d[i]=s[a+i]*Math.sin(p)+s[z-x+i]*Math.cos(p)}}
 return o
}
async function startMusic(){
 try{
  const bytes=Uint8Array.from(atob(ASSETS.music.split(',')[1]),c=>c.charCodeAt(0));
  const src=ac.createBufferSource();src.buffer=seamless(await ac.decodeAudioData(bytes.buffer));src.loop=true;src.connect(musicBus);src.start()
 }catch(e){logError()}
}
function syncAudio(){
 if(!ac)return;
 const on=audioAllowed&&!sysPaused;
 master.gain.value=on&&!muted?1:0;
 (on?ac.resume():ac.suspend()).catch(()=>{})
}
const sfx={
 click:()=>tone(660,.08,'square',.08,0,990),
 drop:()=>{tone(180,.18,'sine',.4,0,60);tone(420,.05,'square',.05)},
 perfect:n=>[0,4,7].forEach((s,i)=>tone(523*2**((s+Math.min(n,12))/12),.3,'triangle',.22,i*.07)),
 bonus:()=>[0,4,7,12,16].forEach((s,i)=>tone(660*2**(s/12),.25,'square',.08,i*.06)),
 over:()=>[392,330,262,196].forEach((f,i)=>tone(f,.4,'sawtooth',.13,i*.18,f*.9))
};

// Game
const levelY=i=>H-190-i*BH;
function spawn(){
 const top=stack[stack.length-1],dir=stack.length%2?1:-1;
 cur={x:dir>0?0:W-top.w,w:top.w,dir,speed:Math.min(150+score*5,370),i:stack.length}
}
function show(s){state=s;['load','menu','paused','over'].forEach(id=>$(id).hidden=id!==s);$('hud').hidden=!(s==='play'||s==='paused')}
function reset(){overTick=null;stack=[{x:90,w:220,i:0}];debris=[];parts=[];texts=[];score=combo=perfects=cam=0;$('score').textContent=0;$('combo').textContent='';$('gems').textContent='';spawn()}
function start(){audio();sfx.click();reset();show('play')}
function burst(x,y,n,color){for(let i=0;i<n;i++){const star=!color&&i%3===0,a=Math.random()*6.28,s=60+Math.random()*190;parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-80,life:1,color:color||COLORS[i%5],star})}}
function drop(){
 if(state!=='play')return;
 const top=stack[stack.length-1],off=cur.x-top.x,y=levelY(cur.i);
 if(Math.abs(off)>=cur.w){debris.push({...cur,y,vy:0});cur=null;return end()}
 if(Math.abs(off)<=6){
  cur.x=top.x;combo++;perfects++;$('gems').innerHTML=`<img src="${ASSETS.images.crystal}" width="34" alt="Perfects"><br>${perfects}`;sfx.perfect(combo);
  burst(cur.x+cur.w/2,y,14+Math.min(combo,8)*3);
  texts.push({s:combo>1?'Perfect ×'+combo:'Perfect',y,life:1,ring:{x:cur.x,w:cur.w}});
  if(combo%3===0&&cur.w<220){const add=Math.min(16,220-cur.w);cur.w+=add;cur.x=Math.max(0,Math.min(W-cur.w,cur.x-add/2));sfx.bonus();texts.push({s:'Wider!',y:y-34,life:1})}
 }else{
  combo=0;const cut=Math.abs(off);
  debris.push({x:off>0?top.x+top.w:cur.x,w:cut,i:cur.i,y,vy:0});
  cur.x=Math.max(cur.x,top.x);cur.w-=cut;sfx.drop();burst(cur.x+(off>0?cur.w:0),y+BH,7,'#fff6e6')
 }
 stack.push({x:cur.x,w:cur.w,i:cur.i,squash:1});
 score+=1+Math.min(combo,5);$('score').textContent=score;
 $('combo').textContent=combo>1?combo+' combo':'';
 shake=calm?0:5;spawn()
}
function end(){
 show('wait');sfx.over();shake=calm?0:12;
 const record=score>best;if(record)best=score;
 save();
 // Counted down by the game loop, so it freezes while YouTube has the game paused
 let wait=.9;
 overTick=dt=>{if((wait-=dt)>0)return;overTick=null;
  $('result').innerHTML=`Score <b>${score}</b><br>${stack.length-1} floors, ${perfects} perfect<br>${record?'New best!':'Best '+best}`;
  $('best').textContent='Best '+best;show('over')}
}

// Drawing
function rr(x,y,w,h,r,c){g.fillStyle=c;g.beginPath();g.roundRect?g.roundRect(x,y,w,h,r):g.rect(x,y,w,h);g.fill()}
function pic(k,x,y,w,h){if(!img[k])return false;g.drawImage(img[k],x,y,w,h);return true}
// Side ornaments keep their proportions; only the middle stretches
function slab(k,x,y,w,h){
 const m=img[k];if(!m)return rr(x,y,w,h,5,'#8c8cff');
 const sw=m.width*.17,dw=Math.min(sw*h/m.height,w/2);
 g.drawImage(m,0,0,sw,m.height,x,y,dw,h);
 g.drawImage(m,sw,0,m.width-sw*2,m.height,x+dw-.5,y,w-dw*2+1,h);
 g.drawImage(m,m.width-sw,0,sw,m.height,x+w-dw,y,dw,h)
}
function sprite(k,cx,y,w){const m=img[k];if(m)g.drawImage(m,cx-w/2,y,w,w*m.height/m.width)}
function block(b,y){
 const s=b.squash||0,x=b.x-s*3,w=b.w+s*6,h=BH-s*5;y+=s*5;
 if(b.i===0)sprite('isle1',x+w/2,y-8,290);
 slab('block'+(b.i?(b.i-1)%3+1:2),x,y,w,h+2);
 if(b.i&&b.i%10===0)sprite('crystal',x+w+2,y-6,26)
}
function sky(k,a){const m=img[k];if(!m||a<=0)return;const s=Math.max(VW/m.width,H/m.height);g.globalAlpha=Math.min(a,1);g.drawImage(m,(W-m.width*s)/2,(H-m.height*s)/2,m.width*s,m.height*s)}
function draw(){
 const floors=stack.length-1;
 g.fillStyle='#14173d';g.fillRect(-off,0,VW,H);
 sky('day',1);sky('sunset',(floors-8)/8);sky('night',(floors-24)/8);
 const night=Math.max(0,Math.min((floors-24)/8,1));g.fillStyle='#fff6e6';
 for(const s of stars){g.globalAlpha=night*(.6+Math.sin(t*2+s.x)*.4);g.beginPath();g.arc(s.x/W*VW-off,(s.y+cam*.15)%H,s.r,0,7);g.fill()}
 g.globalAlpha=.9-night*.4;
 for(let i=0;i<2;i++){const y=(H*.3+i*H*.55+cam*.3)%(H+300)-120;sprite('isle'+(i+2),i?W-45:45,y+Math.sin(t+i*3)*7,100-i*10)}
 g.globalAlpha=.55-night*.25;
 for(let i=0;i<3;i++)sprite('cloud',(i*190+t*(7+i*3))%(W+240)-120,(i*260+80+cam*.5)%(H+240)-120,170+i*25);
 g.globalAlpha=1;
 g.save();g.translate((Math.random()-.5)*shake,cam+(Math.random()-.5)*shake);
 for(const b of stack)if(levelY(b.i)+cam<H+220)block(b,levelY(b.i));
 if(cur&&state!=='menu'&&state!=='load'){const y=levelY(cur.i),cx=cur.x+cur.w/2;
  g.strokeStyle='#fff6e6';g.lineWidth=2;g.beginPath();g.moveTo(cx,y-H);g.lineTo(cx,y-30);g.stroke();
  sprite('crystal',cx,y-34,36);block(cur,y)}
 for(const d of debris)block(d,d.y);
 for(const p of parts){g.globalAlpha=Math.max(p.life,0);if(p.star)sprite('star',p.x,p.y-9,19);else rr(p.x-3,p.y-3,6,6,2,p.color)}
 g.textAlign='center';g.font='700 30px Fredoka,sans-serif';g.lineWidth=5;g.lineJoin='round';
 for(const x of texts){g.globalAlpha=Math.max(x.life,0);const ty=x.y-42-(1-x.life)*30;
  if(x.ring){const e=(1-x.life)*26;g.strokeStyle='#fff6e6';g.strokeRect(x.ring.x-e,x.y-e/2,x.ring.w+e*2,BH+e);const z=34+Math.sin(x.life*3.14)*22;sprite('star',W/2,ty-z-30,z)}
  g.strokeStyle='#14173d';g.strokeText(x.s,W/2,ty);g.fillStyle='#ffc857';g.fillText(x.s,W/2,ty)}
 g.restore();g.globalAlpha=1;
 sprite('cloud',60+Math.sin(t*.4)*15,H-70+cam,300);sprite('cloud',350-Math.sin(t*.3)*15,H-55+cam,260)
}
let last=0;
function loop(now){
 if(sysPaused)return;
 const dt=Math.min((now-last)/1000||0,.033);last=now;
 if(state!=='paused'){
  t+=dt;shake*=.85;if(overTick)overTick(dt);
  if(state==='play'&&cur){cur.x+=cur.dir*cur.speed*dt;if(cur.x+cur.w>W){cur.x=W-cur.w;cur.dir=-1}if(cur.x<0){cur.x=0;cur.dir=1}}
  cam+=(Math.max(0,stack.length*BH-H*.35)-cam)*Math.min(dt*5,1);
  for(const b of stack)if(b.squash)b.squash=Math.max(0,b.squash-dt*6);
  for(const d of debris){d.vy+=900*dt;d.y+=d.vy*dt}
  for(const p of parts){p.vy+=420*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt*1.1}
  for(const x of texts)x.life-=dt*1.1;
  parts=parts.filter(p=>p.life>0);texts=texts.filter(x=>x.life>0);debris=debris.filter(d=>d.y+cam<H+80)
 }
 draw();raf=requestAnimationFrame(loop)
}
function pause(){if(state==='play'){show('paused');syncAudio()}}
function resume(){if(state==='paused'){show('play');audio();sfx.click()}}
cv.addEventListener('pointerdown',e=>{e.preventDefault();if(!sysPaused&&state==='play'&&e.button===0){audio();drop()}});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keydown',e=>{
 if(sysPaused)return;
 if(e.code==='Escape'||e.code==='KeyP'){state==='paused'?resume():pause();return}
 if((e.code==='Space'||e.code==='Enter'||e.code==='NumpadEnter')&&e.target.tagName!=='BUTTON'){
  e.preventDefault();if(e.repeat)return;
  if(state==='play'){audio();drop()}else if(state==='menu'||state==='over')start();else if(state==='paused')resume()
 }
});
const on=(id,fn)=>$(id).onclick=e=>{e.currentTarget.blur();if(!sysPaused)fn(e)};
on('play',start);on('again',start);on('resume',resume);
on('pause',()=>{sfx.click();pause()});
on('mute',()=>{muted=!muted;$('mute').classList.toggle('off',muted);$('mute').setAttribute('aria-pressed',muted);audio();sfx.click()});

if(YT){
 // YouTube owns mute and visibility: no in-game mute button, no Page Visibility API
 $('mute').hidden=true;
 audioAllowed=YT.system.isAudioEnabled();
 YT.system.onAudioEnabledChange(v=>{audioAllowed=v;syncAudio()});
 YT.system.onPause(()=>{
  sysPaused=true;cancelAnimationFrame(raf);
  if(state==='play')show('paused');
  syncAudio();best=Math.max(best,score);save()
 });
 YT.system.onResume(()=>{
  if(!sysPaused)return;
  sysPaused=false;last=performance.now();raf=requestAnimationFrame(loop);syncAudio()
 });
}else document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();best=Math.max(best,score);save();if(ac)ac.suspend()}else syncAudio()});

(async()=>{
 resize();reset();draw();raf=requestAnimationFrame(loop);
 const loading=load();
 // Report the first frame once the loading screen has been painted
 await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 if(YT)YT.game.firstFrameReady();
 const list=Object.entries(ASSETS.images);let n=0;
 await Promise.all(list.map(([k,src])=>new Promise(done=>{
  const finish=()=>{$('bar').firstChild.style.width=++n/list.length*100+'%';done()};
  if(!src)return finish();
  const i=new Image();i.onload=()=>{img[k]=i;finish()};i.onerror=finish;i.src=src
 })));
 await Promise.all([loading,document.fonts?document.fonts.ready:0]);
 $('best').textContent=best?'Best '+best:'';show('menu');
 requestAnimationFrame(()=>{if(YT)YT.game.gameReady()})
})();
