(()=>{
 document.addEventListener('change',e=>{
  const select=e.target;if(select.matches('[data-draft-select]')){const option=select.selectedOptions[0],form=select.form;if(select.value.startsWith('ZDI-')){location.assign('/api/publishing/studio?draft='+encodeURIComponent(select.value));return;}form.elements.date.value=option.dataset.date||'';form.elements.time.value=option.dataset.time||'';form.querySelectorAll('[data-slide-select]').forEach((s,i)=>{s.value=[...s.options].find(o=>o.dataset.topic===option.dataset.topic&&Number(o.dataset.slide)===i+1)?.value||'';s.dispatchEvent(new Event('change',{bubbles:true}));});const edit=form.querySelector('.edit-caption');if(edit)edit.href='/?view=content&draft='+encodeURIComponent(select.value);}
  if(select.matches('[data-slide-select]')){const img=select.closest('.slide-choice').querySelector('img');img.hidden=!select.value;if(select.value)img.src='/api/publishing/media?id='+encodeURIComponent(select.value);else img.removeAttribute('src');}
  if(select.matches('[data-format-select]')&&select.value==='text'){select.form.querySelectorAll('[data-slide-select]').forEach(s=>{s.value='';s.dispatchEvent(new Event('change',{bubbles:true}));});}
 });
})();
