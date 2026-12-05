(()=>{
 const scene=document.querySelector('#field'),canvas=document.createElement('canvas');canvas.className='field-register';canvas.setAttribute('aria-hidden','true');scene.append(canvas);const c=canvas.getContext('2d');if(!c)return;
 let positions=[],clock=0,phase=-1,pulse=0,serial=0,mode='hybrid',lastW=0,lastH=0;
 const keys=['yin','nao','shang','xia','yin','nao','shang','yin'];const glyphs=keys.map((key,i)=>{const b=document.createElement('button');b.className='terrain-glyph';b.dataset.node=String(i);b.setAttribute('aria-label',`Inspect ${notation[key].name} traditional notation node`);b.innerHTML=glyph(notation[key]);b.addEventListener('click',()=>{const existing=scene.querySelector(`[data-notation="${key}"] .notation-element`)||document.querySelector(`[data-notation="${key}"] .notation-element`);existing?.click();});scene.append(b);return b;});
 const ledger=scene.querySelector('.signal-ledger pre');ledger.textContent=signalRows.slice(0,7).join('\n');
 window.addEventListener('signal-burst',e=>{serial=e.detail.serial;pulse=1;ledger.textContent=Array.from({length:7},(_,i)=>signalRows[(serial+i)%signalRows.length]).join('\n');});
 function render(){const w=scene.clientWidth,h=scene.clientHeight,dpr=Math.min(devicePixelRatio||1,1.5);if(w!==lastW||h!==lastH){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);c.setTransform(dpr,0,0,dpr,0,0);lastW=w;lastH=h;}c.clearRect(0,0,w,h);const phone=w<700;const right=phone?w:w*.745,base=phone?960:h-45;const points=positions.filter(p=>p.x>24&&p.x<right-15&&p.y>80&&p.y<base);
 if(mode==='ink'){glyphs.forEach(g=>g.hidden=true);return;}c.save();c.beginPath();c.rect(0,0,right,base);c.clip();
 // Fine grain is spatially fixed; it does not flash with the signal.
 c.fillStyle='rgba(213,204,173,.23)';for(let i=0;i<(phone?280:800);i++){const x=((i*73.317)%1)*right,y=((i*31.791)%1)*base;c.fillRect(x,y,.7,.7);}
 const step=Math.floor(clock/140);c.lineWidth=.55;
 // Connections are rebuilt quickly between image samples. Their geometry is editorial.
 c.beginPath();for(let i=0;i<points.length;i+=phone?4:2){const p=points[i];const offset=1+(step+i)%9;const q=points[(i+offset)%points.length];const d=Math.hypot(q.x-p.x,q.y-p.y);if(d>12&&d<135){c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);}}c.strokeStyle='rgba(199,207,180,.32)';c.stroke();
 // Closely spaced contour bundles move through the surface as connective tissue.
 for(let k=0;k<5;k++){const start=points[(k*39+17)%Math.max(1,points.length)];const end=points[(k*71+91)%Math.max(1,points.length)];if(!start||!end)continue;for(let j=0;j<6;j++){const bend=45+j*4+Math.sin(clock*.0007+k)*12;c.beginPath();c.moveTo(start.x,start.y+j*2);c.bezierCurveTo(start.x+bend,start.y+80,end.x-bend,end.y+40,end.x,end.y+j*2);c.strokeStyle=`rgba(188,207,187,${.12+j*.018})`;c.stroke();}}
 const count=phone?50:145;c.font='8px "Courier New",monospace';for(let i=0;i<points.length;i+=Math.max(1,Math.floor(points.length/count))){const p=points[i],v=Math.sin(clock*.009+i)*.7;const size=2+(i%4);c.strokeStyle='rgba(219,211,181,.38)';c.strokeRect(p.x-size+v,p.y-size-v,size*2,size*2);c.fillStyle='rgba(222,216,192,.68)';c.fillRect(p.x,p.y,1.3,1.3);if(!phone&&i%5===0){c.fillStyle='rgba(218,212,187,.61)';c.fillText(`${p.u.toFixed(2)} / ${p.v.toFixed(2)}`,p.x+7,p.y-5);}}

 // Moving registration rectangles: hold, stretch, subdivide, then reassemble.
 // Their anchors are projected mountain samples; the words are existing project vocabulary.
 const vocabulary=['REORIENTING AGENCY','RESPONSE / ANTICIPATION','MULTISPECIES ECOLOGIES','PLANT / HUMAN / PROSTHETIC ACTOR','MOVEMENT / SOUND','CONDITIONS OF ENCOUNTER'];
 const groups=phone?4:9;const cycle=clock/5100,epoch=Math.floor(cycle),raw=Math.min(1,(cycle%1)*4),ease=raw*raw*(3-2*raw);
 for(let k=0;k<groups;k++){
  const anchor=points[(k*59+23)%Math.max(1,points.length)];if(!anchor)continue;
  const shape=phase=>{const seed=(k*17+phase*11)%29;return{x:anchor.x+(seed%3-1)*24,y:anchor.y-35+(seed%5)*9,w:(phone?38:70)+(seed%4)*(phone?13:25),h:26+(seed%6)*(phone?12:19)};};
  const a=shape(epoch),b=shape(epoch+1),box={};for(const key of ['x','y','w','h'])box[key]=a[key]+(b[key]-a[key])*ease;
  box.x=Math.max(phone?12:w*.18,Math.min(right-box.w-8,box.x-box.w/2));box.y=Math.max(100,Math.min(base-box.h-85,box.y));
  for(let j=0;j<3;j++){const off=j*(3+ease*4);c.strokeStyle=`rgba(206,211,182,${.38-j*.085})`;c.lineWidth=.6;c.strokeRect(box.x-off,box.y+off,box.w+off*2,box.h);}
  c.fillStyle='rgba(39,45,38,.47)';c.fillRect(box.x,box.y,box.w,15);c.font=`${phone?7:9}px "Courier New",monospace`;c.fillStyle='rgba(232,228,200,.9)';
  c.save();c.beginPath();c.rect(box.x+3,box.y+1,box.w-6,box.h-2);c.clip();const word=vocabulary[(k+epoch)%vocabulary.length];c.fillText(word,box.x+4,box.y+11);
  const rows=2+k%4;for(let row=0;row<rows;row++){c.fillStyle=`rgba(219,217,188,${.5-row*.05})`;c.font=`${phone?6:8}px "Courier New",monospace`;const text=vocabulary[(k+row+1)%vocabulary.length].toLowerCase();c.fillText(text,box.x+5+ease*(row%2)*11,box.y+26+row*12);}
  c.restore();c.strokeStyle='rgba(206,214,186,.42)';c.beginPath();c.moveTo(box.x+box.w,box.y+box.h/2);c.lineTo(anchor.x,anchor.y);c.stroke();
  c.fillStyle='rgba(229,225,195,.85)';c.fillRect(anchor.x-2,anchor.y-2,4,4);
 }
 scene.dataset.registrationEpoch=String(epoch);scene.dataset.registrationFrame=String(Math.round(clock));
 c.restore();glyphs.forEach((g,i)=>{const p=points[(i*53+37)%Math.max(1,points.length)];g.hidden=!p||(phone&&i>3);if(!p)return;g.style.left=`${p.x-13}px`;g.style.top=`${p.y-18}px`;g.style.transform=`rotate(${Math.sin(clock*.0004+i)*9}deg) translate(${Math.sin(clock*.007+i)*.8}px,${Math.cos(clock*.006+i)*.8}px)`;});
 const next=Math.floor(clock/4300)%4;if(next!==phase){phase=next;scene.dataset.typePhase=String(phase);}scene.dataset.networkFrame=String(step);
 }
 window.addEventListener('terrain-frame',e=>{positions=e.detail.points;clock=e.detail.time;pulse=e.detail.pulse;mode=e.detail.mode;render();});
 // If WebGL is unavailable, keep the existing ink/point surface and source controls usable.
 if(!scene.querySelector('[data-renderer="webgl"]')){glyphs.forEach(g=>g.hidden=true);scene.dataset.typePhase='0';}
})();
