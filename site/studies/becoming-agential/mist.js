// Procedural atmosphere: an editorial construction, not measured plant data.
(()=>{
 const scene=document.querySelector('#field');if(!scene)return;
 const canvas=document.createElement('canvas');canvas.className='signal-mist';canvas.setAttribute('aria-hidden','true');scene.append(canvas);const c=canvas.getContext('2d');if(!c)return;
 // Cache soft, irregular vapour once; animate its position rather than its pixels.
 const vapour=document.createElement('canvas');vapour.width=640;vapour.height=180;const v=vapour.getContext('2d');
 for(let i=0;i<24;i++){const x=75+i*21,y=90+Math.sin(i*1.7)*24,r=30+(i*13%30);v.save();v.translate(x,y);v.scale(1.7,.65);const g=v.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,'rgba(220,217,193,.13)');g.addColorStop(.45,'rgba(210,213,193,.06)');g.addColorStop(1,'rgba(210,213,193,0)');v.fillStyle=g;v.fillRect(-r,-r,r*2,r*2);v.restore();}
 const keys=['yin','shang','nao','xia','yin','shang'];const nodes=keys.map((key,i)=>{const b=document.createElement('button');b.className='terrain-glyph mist-glyph';b.setAttribute('aria-label',`Inspect ${notation[key].name} traditional notation in the mist`);b.innerHTML=glyph(notation[key]);b.addEventListener('click',()=>document.querySelector(`[data-notation="${key}"] .notation-element`)?.click());scene.append(b);return b;});
 let width=0,height=0,lastTime=0;const fade=x=>Math.max(0,Math.min(1,(x+.03)/.24,(1.04-x)/.31));
 function render(time=0,mode='hybrid'){
  lastTime=time;const w=scene.clientWidth,h=scene.clientHeight,phone=w<700,stage=phone?960:h-70;
  if(w!==width||h!==height){width=w;height=h;canvas.width=w;canvas.height=h;}
  c.clearRect(0,0,w,h);if(mode==='ink'){nodes.forEach(n=>n.hidden=true);return;}
  const tick=Math.floor(time/190);let nodeIndex=0;
  for(let band=0;band<3;band++){
   const speed=band===1?-1:1,period=100000+band*19000;
   const travel=((time/period*speed+band*.31+.22)%1+1)%1;
   const cx=(travel*1.7-.35)*w,cy=stage*(.32+band*.205)+Math.sin(time*.00008+band)*12;
   const span=w*(phone?.92:.58),tall=phone?67:100;const opacity=fade(cx/w);
   c.globalAlpha=opacity*(band===1?.7:1);c.drawImage(vapour,cx-span/2,cy-tall/2,span,tall);
   const edge=[];const count=phone?44:76;
   for(let i=0;i<count;i++){const u=i/(count-1),envelope=Math.sin(u*Math.PI);const x=cx+(u-.5)*span,y=cy+(Math.sin(u*19+band)*9+Math.sin(u*43)*4)*envelope+(i%2?1:-1)*tall*.19*envelope;edge.push({x,y});}
   // Broken contour trails and rapidly reconfigured cross-links ride the slow vapour.
   c.lineWidth=.55;
   for(let i=0;i<edge.length;i++){const p=edge[i],alpha=fade(p.x/w)*Math.sin(i/(count-1)*Math.PI);c.globalAlpha=alpha;c.fillStyle='rgba(222,220,194,.48)';c.fillRect(p.x,p.y,i%7?1:2,1);
    if((i+tick)%5!==0&&i<edge.length-1){const q=edge[i+1];c.strokeStyle='rgba(202,216,192,.25)';c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.stroke();}
    if((i+tick)%7===0){const q=edge[Math.min(count-1,i+3+(tick%5))];c.strokeStyle='rgba(207,219,195,.32)';c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y+Math.sin(time*.002+i)*5);c.stroke();}
   }
   for(const fraction of [.31,.69]){const n=nodes[nodeIndex++],p=edge[Math.floor(fraction*(count-1))],a=fade(p.x/w);n.hidden=a<.12||(phone&&nodeIndex%2===0);n.style.left=`${p.x-12}px`;n.style.top=`${p.y-16}px`;n.style.opacity=String(a*.6);n.style.transform=`rotate(${Math.sin(time*.0002+nodeIndex)*11}deg)`;}
  }
  // Evaporate into both columns, rather than ending at a rectangular panel boundary.
  c.globalAlpha=1;c.globalCompositeOperation='destination-in';const mask=c.createLinearGradient(0,0,w,0);for(const [at,a]of[[0,0],[.08,.12],[.23,1],[.68,1],[.79,.3],[.92,.07],[1,0]])mask.addColorStop(at,`rgba(0,0,0,${a})`);c.fillStyle=mask;c.fillRect(0,0,w,h);c.globalCompositeOperation='source-over';scene.dataset.mistFrame=String(Math.round(time));
 }
 window.addEventListener('terrain-frame',e=>render(e.detail.time,e.detail.mode));
 document.querySelectorAll('button[data-surface]').forEach(b=>b.addEventListener('click',()=>render(lastTime,b.dataset.surface)));
 new ResizeObserver(()=>render(lastTime,document.body.dataset.surface||'hybrid')).observe(scene);
})();
