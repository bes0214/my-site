/* Canvas can read same-origin artwork directly. File previews use embedded copies. */
const portableArtworkReady = location.protocol === 'file:' ? new Promise(resolve => {
  const bundle = document.createElement('script');
  bundle.onload = bundle.onerror = resolve;
  bundle.src = 'assets/portable-art.js';
  document.head.append(bundle);
}) : null;

window.loadOpeningArtwork = async function(onLoad) {
  if (portableArtworkReady) await portableArtworkReady;
  const img = new Image();
  img.src=window.portableOpeningArt?.cover || 'assets/brand-loop.webp';
  const title=new Image(),light=new Image(),pearls=new Image(),grain=new Image();
  title.src=window.portableOpeningArt?.title || 'assets/brand-type.png';
  light.src=window.portableOpeningArt?.light || 'assets/brand-light.png';
  pearls.src=window.portableOpeningArt?.pearls || 'assets/brand-pearls.webp';
  grain.src=window.portableOpeningArt?.grain || 'assets/brand-grain.webp';
  Promise.all([img.decode(),title.decode(),light.decode(),pearls.decode().catch(()=>null),grain.decode().catch(()=>null)]).then(() => {
    const bitmap = document.createElement('canvas');
    bitmap.width = img.naturalWidth;
    bitmap.height = img.naturalHeight;
    const brush = bitmap.getContext('2d', {willReadFrequently:true});
    brush.drawImage(img,0,0);
    const pixels = brush.getImageData(0,0,bitmap.width,bitmap.height).data;
    const beads = [];
    for (let y=0; y<bitmap.height; y+=2) {
      for (let x=0; x<bitmap.width; x+=2) {
        const offset=4*(y*bitmap.width+x);
        const r=pixels[offset],g=pixels[offset+1],b=pixels[offset+2];
        if(b-r>61 && b-g>14 && g>r+13) beads.push([x,y,r,g,b]);
      }
    }
    onLoad(img,beads,title,light,pearls,grain);
  }).catch(()=>{});
};
