// Source symbol images are withheld from the public test page; names and paraphrased descriptions only.
const notation={"shang": {"name": "Shang2", "action": "Upward glide", "description": "Firm upward movement to the marked position.", "page": 31, "source": "design-references/becoming-agential/guqin-glissando-notation-table.jpg", "image": null, "curve": null}, "xia": {"name": "Xia4", "action": "Downward glide", "description": "Firm downward movement to the marked position.", "page": 31, "source": "design-references/becoming-agential/guqin-glissando-notation-table.jpg", "image": null, "curve": null}, "yin": {"name": "Yin2", "action": "Small-degree vibrato", "description": "Move around the tone for two or three rounded oscillations, returning to the original position and gradually diminishing.", "page": 33, "source": "design-references/becoming-agential/guqin-vibrato-notation-and-pitch-curves.jpg", "image": null, "curve": null}, "nao": {"name": "Nao2 / Rou2", "action": "Medium-degree vibrato", "description": "Move to one side of the tone and return, with gradually decreasing variation.", "page": 33, "source": "design-references/becoming-agential/guqin-vibrato-notation-and-pitch-curves.jpg", "image": null, "curve": null}};

function glyph(n){return `<span class="notation-symbol notation-text" aria-hidden="true">${n.name.split(' ')[0].replace(/[0-9]/g,'')}</span>`;}
function sourceCurve(n){return n.curve?`<img class="notation-source-curve" src="${n.curve}" alt="Source pitch and time diagram for ${n.name}">`:'';}
document.querySelectorAll('[data-notation]').forEach(host=>{
 const n=notation[host.dataset.notation];const b=document.createElement('button');b.className='notation-element';b.setAttribute('aria-label',`${n.name}: ${n.action}. Read source notation`);
 b.innerHTML=`${glyph(n)}<span class="notation-meta"><span class="notation-name">${n.name}</span><span class="notation-action">${n.action}</span>${sourceCurve(n)}</span>`;
 b.addEventListener('click',()=>{document.querySelector('#notation-detail').innerHTML=`<p class="eyebrow">Traditional guqin notation / ${n.page}</p>${glyph(n)}<h2 id="notation-title">${n.name} — ${n.action}</h2><p class="notation-description">${n.description}</p>${sourceCurve(n)}<p class="source-marker">Described from the supplied photograph of <i>Standards of the Guqin</i>, Juni Lefeuille Yeung, p. ${n.page}. Description is a paraphrase. Source: ${n.source}. Page drift is editorial movement.</p>`;document.querySelector('#notation-dialog').showModal();});
 host.append(b);if(host.classList.contains('notation-study')){const text=document.createElement('p');text.className='notation-description';text.textContent=n.description;host.append(text);}
});

document.querySelectorAll('[data-signal]').forEach(host=>{
 host.innerHTML='<button class="signal-read">Read signal ↗</button><div class="signal-scroll" tabindex="0" role="region" aria-label="Recorded output, advancing in bursts; focus to hold"><pre class="signal-feed"></pre></div><span class="signal-label">RECORDED RHYTHM / 00:20</span>';
 host.querySelector('button').addEventListener('click',()=>document.querySelector('#signal-dialog').showModal());
});
document.querySelector('#signal-detail').textContent=signalRows.join('\n');
