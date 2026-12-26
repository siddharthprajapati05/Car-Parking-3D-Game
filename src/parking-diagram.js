export function drawParkingDiagram(canvas,car,level,accuracy,baySize) {
  const ctx=canvas.getContext('2d');
  const {width,height}=canvas;
  const bayWidth=level.bayWidth??baySize.width,bayLength=level.bayLength??baySize.length;
  const scale=(height-26)/bayLength;
  ctx.clearRect(0,0,width,height);
  ctx.save();
  ctx.translate(width/2,height/2);
  ctx.fillStyle='#14232d';
  ctx.fillRect(-bayWidth*scale/2,-bayLength*scale/2,bayWidth*scale,bayLength*scale);
  ctx.strokeStyle='#85d9d1'; ctx.lineWidth=2;
  ctx.strokeRect(-bayWidth*scale/2,-bayLength*scale/2,bayWidth*scale,bayLength*scale);
  ctx.setLineDash([4,5]); ctx.strokeStyle='#567784'; ctx.lineWidth=1;
  ctx.beginPath();
  ctx.moveTo(0,-bayLength*scale/2); ctx.lineTo(0,bayLength*scale/2);
  ctx.moveTo(-bayWidth*scale/2,0); ctx.lineTo(bayWidth*scale/2,0);
  ctx.stroke(); ctx.setLineDash([]);
  ctx.translate(-accuracy.lateral*scale,-accuracy.longitudinal*scale);
  ctx.rotate(level.bay[2]-car.angle);
  const w=car.w*scale,d=car.d*scale;
  ctx.beginPath(); ctx.roundRect(-w/2,-d/2,w,d,5);
  ctx.fillStyle='#4294a9'; ctx.fill();
  ctx.lineWidth=2; ctx.strokeStyle='#bceaf2'; ctx.stroke();
  ctx.fillStyle='#173c4e'; ctx.fillRect(-w*.35,-d*.25,w*.70,d*.37);
  ctx.fillStyle='#e8faff'; ctx.fillRect(-w*.39,-d*.44,w*.22,3); ctx.fillRect(w*.17,-d*.44,w*.22,3);
  ctx.restore();
}
