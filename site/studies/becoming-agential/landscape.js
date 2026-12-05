// Image-derived spatial study. Tonal depth is an artistic construction, not measured geometry.
(()=>{
 let mode='hybrid',pulse=0,serial=0,clock=0,previous=0;const pointer={x:0,y:0};const surfaces=[];
 document.body.dataset.surface=mode;
 document.querySelectorAll('button[data-surface]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.surface;document.body.dataset.surface=mode;document.querySelectorAll('button[data-surface]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));surfaces.forEach(s=>s.dirty=true);}));
 window.addEventListener('signal-burst',e=>{pulse=1;serial=e.detail.serial;surfaces.forEach(s=>s.dirty=true);});
 document.querySelectorAll('.scene').forEach(scene=>{scene.addEventListener('pointermove',e=>{const r=scene.getBoundingClientRect();pointer.x=(e.clientX-r.left)/r.width*2-1;pointer.y=(e.clientY-r.top)/r.height*2-1;});scene.addEventListener('pointerleave',()=>{pointer.x=0;pointer.y=0;});});
 document.querySelectorAll('.computational-landscape:not([data-renderer="webgl"])').forEach(host=>{
 const img=host.querySelector('img');const canvas=document.createElement('canvas');canvas.className='surface-register';canvas.setAttribute('aria-hidden','true');host.append(canvas);
 const ctx=canvas.getContext('2d',{alpha:true});if(!ctx)return;
 const state={host,img,canvas,ctx,points:[],rows:[],dirty:true,w:0,h:0,px:0,py:0,dark:!!host.closest('#field'),trails:[]};surfaces.push(state);
 function sample(){const cols=112,rows=Math.round(cols*img.naturalHeight/img.naturalWidth);const sampleCanvas=document.createElement('canvas');sampleCanvas.width=cols;sampleCanvas.height=rows;const c=sampleCanvas.getContext('2d',{willReadFrequently:true});c.drawImage(img,0,0,cols,rows);const pixels=c.getImageData(0,0,cols,rows).data;const tone=(i)=>(pixels[i]*.2126+pixels[i+1]*.7152+pixels[i+2]*.0722)/255;
 for(let y=1;y<rows-1;y++){const row=[];for(let x=1;x<cols-1;x++){const i=(y*cols+x)*4,a=pixels[i+3]/255;if(a<.25){row.push(null);continue;}const l=tone(i),edge=Math.min(1,Math.abs(l-tone(i+4))+Math.abs(l-tone(i+cols*4)));const pt={x:x/(cols-1)-.5,y:y/(rows-1)-.5,z:(l-.45)*.23+edge*.15,a,l,edge,col:x,row:y};state.points.push(pt);row.push(pt);}state.rows.push(row);}
 host.dataset.samples=String(state.points.length);state.dirty=true;}
 if(img.complete&&img.naturalWidth)sample();else img.addEventListener('load',sample,{once:true});
 new ResizeObserver(()=>{state.dirty=true;}).observe(host);
 });
 function draw(s){const {host,canvas,ctx}=s;const w=host.clientWidth,h=host.clientHeight;if(!w||!h||!s.points.length)return;const padding=42,dpr=Math.min(devicePixelRatio||1,1.5);if(s.w!==w||s.h!==h){s.w=w;s.h=h;canvas.width=Math.round((w+padding*2)*dpr);canvas.height=Math.round((h+padding*2)*dpr);canvas.style.width=`${w+padding*2}px`;canvas.style.height=`${h+padding*2}px`;ctx.setTransform(dpr,0,0,dpr,0,0);}
 ctx.clearRect(0,0,w+padding*2,h+padding*2);if(mode==='ink')return;
 const scale=Math.min(w/s.img.naturalWidth,h/s.img.naturalHeight),iw=s.img.naturalWidth*scale,ih=s.img.naturalHeight*scale;const amount=mode==='signal'?1:.67;
 const yaw=s.px*.38+(mode==='signal'?.09:.035),pitch=s.py*.16;const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch);const depth=Math.min(iw,ih)*1.25;
 const project=(p,offset=0)=>{const z=p.z*depth*(1+pulse*.38)+offset;const x=p.x*iw;const y=p.y*ih;let xx=x*cy+z*sy,zz=z*cy-x*sy;let yy=y*cx-zz*sx;zz=zz*cx+y*sx;const perspective=1000/(1000-zz);const band=Math.sin(p.row*.16+serial*.7);const shift=pulse*band*(p.edge>.14?9:2);return [padding+w/2+(xx+shift)*perspective,padding+h/2+yy*perspective];};
 const dark=s.dark;const rgb=dark?'171,216,199':'35,80,63';ctx.lineWidth=.55;
 // Scan strips follow the sampled tonal relief and break at transparent mist.
 for(let r=0;r<s.rows.length;r+=mode==='signal'?2:4){const row=s.rows[r];ctx.beginPath();let drawing=false;for(const p of row){if(!p){drawing=false;continue;}const [x,y]=project(p);if(drawing)ctx.lineTo(x,y);else ctx.moveTo(x,y);drawing=true;}ctx.strokeStyle=`rgba(${rgb},${(dark?.34:.28)*amount})`;ctx.stroke();}
 // Short offset echoes emphasize ridge edges rather than outlining a rectangle.
 for(let layer=0;layer<(mode==='signal'?3:2);layer++){ctx.beginPath();for(const row of s.rows){for(let c=1;c<row.length;c++){const p=row[c],q=row[c-1];if(!p||!q||p.edge<.16||p.row%3!==0)continue;const a=project(q,layer*11),b=project(p,layer*11);ctx.moveTo(a[0]+layer*3,a[1]);ctx.lineTo(b[0]+layer*3,b[1]);}}ctx.strokeStyle=`rgba(${rgb},${(.36-layer*.09)*amount})`;ctx.stroke();}
 // Point samples carry tonal density; larger edge samples act as registrations.
 ctx.fillStyle=`rgba(${rgb},${dark?.77:.65})`;for(const p of s.points){if(mode==='hybrid'&&p.edge<.13&&(p.col+p.row)%9!==0)continue;if(p.row%2&&p.col%2)continue;const [x,y]=project(p);const size=(p.edge>.2?1.45:.8)*(mode==='signal'?1.2:1);ctx.globalAlpha=p.a*(.4+p.l*.6);ctx.fillRect(x,y,size,size);}ctx.globalAlpha=1;
 // Feedback memory is sparse and tied to the measured update burst.
 if(pulse>.15){ctx.beginPath();for(let i=serial%29;i<s.points.length;i+=137){const p=s.points[i],a=project(p),b=project(p,22*pulse);ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0]+pulse*13,b[1]-pulse*4);}ctx.strokeStyle=`rgba(${rgb},${pulse*.45})`;ctx.stroke();}
 host.dataset.renderMode=mode;host.dataset.renderFrame=String(Math.round(clock));
 }
 function frame(t){requestAnimationFrame(frame);if(t-previous<42)return;const dt=previous?Math.min(t-previous,100):0;previous=t;const held=document.hidden||document.body.classList.contains('motion-paused')||!!document.querySelector('dialog[open]');if(!held){clock+=dt;pulse=Math.max(0,pulse-dt/1100);}
 surfaces.forEach(s=>{if(s.host.closest('.scene').hidden)return;const pointerChanged=Math.abs(s.px-pointer.x)>.001||Math.abs(s.py-pointer.y)>.001;if(!held){s.px+=(pointer.x-s.px)*.13;s.py+=(pointer.y-s.py)*.13;}if(s.dirty||(!held&&(pointerChanged||pulse>0))){draw(s);s.dirty=false;}});
 }
 requestAnimationFrame(frame);
})();
