(()=>{
 function update(track){const stage=track.closest('.media-stage'),counter=stage?.querySelector('.counter');if(counter)counter.textContent=(Math.round(track.scrollLeft/Math.max(1,track.clientWidth))+1)+' / '+track.children.length;}
 document.addEventListener('scroll',e=>{if(e.target.classList?.contains('carousel-track'))update(e.target);},true);
 document.addEventListener('click',e=>{const control=e.target.closest('[data-carousel-move]');if(!control)return;const track=control.closest('.media-stage')?.querySelector('.carousel-track');if(track)track.scrollBy({left:Number(control.dataset.carouselMove)*track.clientWidth,behavior:'smooth'});});
})();
