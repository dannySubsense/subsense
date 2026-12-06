// Re-typeset excerpt driven by measured display-update onsets, not a live plant feed.
(()=>{
 const hosts=[...document.querySelectorAll('[data-signal]')];let elapsed=0,last=0,index=0,rowCursor=0,serial=0;
 const lines=Array.from({length:120},(_,i)=>signalRows[i%signalRows.length]);
 function render(){hosts.forEach(h=>{h.querySelector('pre').textContent=lines.join('\n');h.dataset.revision=String(serial);});}
 render();
 function tick(t){const dt=last?Math.min(t-last,100):0;last=t;
 const held=document.hidden||document.body.classList.contains('motion-paused')||document.querySelector('dialog[open]')||hosts.some(h=>!h.closest('.scene').hidden&&(h.matches(':hover')||h.contains(document.activeElement)));
 if(!held){elapsed+=dt;while(index<recordedOnsets.length&&elapsed>=recordedOnsets[index]){lines.shift();const row=signalRows[rowCursor++%signalRows.length];lines.push(row);serial++;index++;render();window.dispatchEvent(new CustomEvent('signal-burst',{detail:{serial,values:row.split(',').map(Number)}}));}if(elapsed>=20000){elapsed%=20000;index=0;}}
 requestAnimationFrame(tick);
 }
 requestAnimationFrame(tick);
})();
