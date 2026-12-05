const recordedOnsets=[1100, 1300, 1400, 1700, 1900, 3000, 3100, 3500, 3600, 3800, 4100, 4300, 5100, 5600, 5900, 6100, 6300, 8400, 8500, 9800, 10000, 10700, 10800, 11800, 11900, 12600, 12800, 13100, 13600, 13700, 14000, 14100, 14200, 14400, 14700, 16300, 17000, 17100, 17300, 18100, 18400, 18500, 19000, 19100];
// Re-typeset excerpt driven by measured display-update onsets, not a live plant feed.
(()=>{
 const hosts=[...document.querySelectorAll('[data-signal]')];let elapsed=0,last=0,index=0,rowCursor=0,serial=0;
 const lines=Array.from({length:64},(_,i)=>signalRows[i%signalRows.length]);
 function render(){hosts.forEach(h=>{h.querySelector('pre').textContent=lines.join('\n');h.dataset.revision=String(serial);});}
 render();
 function tick(t){const dt=last?Math.min(t-last,100):0;last=t;
 const held=document.hidden||document.body.classList.contains('motion-paused')||document.querySelector('dialog[open]')||hosts.some(h=>!h.closest('.scene').hidden&&(h.matches(':hover')||h.contains(document.activeElement)));
 if(!held){elapsed+=dt;while(index<recordedOnsets.length&&elapsed>=recordedOnsets[index]){lines.shift();const row=signalRows[rowCursor++%signalRows.length];lines.push(row);serial++;index++;render();window.dispatchEvent(new CustomEvent('signal-burst',{detail:{serial,values:row.split(',').map(Number)}}));}if(elapsed>=20000){elapsed%=20000;index=0;}}
 requestAnimationFrame(tick);
 }
 requestAnimationFrame(tick);
})();
