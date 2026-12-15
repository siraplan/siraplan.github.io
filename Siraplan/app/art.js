// Small isometric classroom in the page heading.
function classroom() {
  const ctx = $('illustration').getContext('2d');
  ctx.scale(2,2);
  ctx.lineJoin = 'round';
  const point = (x,y,z=0) => [282 + (x-y)*.94, 16 + (x+y)*.35 - z];
  function polygon(points, color) {
    ctx.beginPath();
    for (const coords of points) ctx.lineTo(...point(...coords));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  function box(x,y,z,w,d,h,top,side,front) {
    polygon([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]],side);
    polygon([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h]],front);
    polygon([[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]],top);
  }
  const light = ctx.createRadialGradient(280,85,5,280,85,215);
  light.addColorStop(0,'#dfdcfc');
  light.addColorStop(1,'#f6f6fb00');
  ctx.fillStyle = light;
  ctx.fillRect(0,0,550,160);
  ctx.strokeStyle = '#dcd8f58c';
  ctx.lineWidth = .8;
  for (let i=-100;i<=300;i+=32) {
    for (const flip of [true,false]) {
      ctx.beginPath();
      for (const t of [-120,380]) ctx.lineTo(...(flip ? point(i,t) : point(t,i)));
      ctx.stroke();
    }
  }
  const desk = (x,y,dark,paper) => {
    polygon([[x-4,y+2],[x+42,y+2],[x+42,y+40],[x-4,y+40]],'#8776cf21');
    for (const offset of [2,33]) box(x+offset,y+1,0,3,15,15,'#eeeaff','#9489d6','#b4abe3');
    box(x,y,15,39,21,3,'#ffffff','#a395de','#c5b9ef');
    if (paper) {
      box(x+6,y+4,18,14,11,.6,paper,'#b2a6e8','#b2a6e8');
      box(x+23,y+8,18,10,1.5,.5,'#7356cd','#7356cd','#7356cd');
    }
    const shades = dark ? ['#9379ef','#6041c7','#7653df'] : ['#d4cbff','#9686e9','#b2a1f3'];
    box(x+12,y+23,0,3,10,10,'#dbd2fb','#a692de','#bfb0ee');
    box(x+25,y+23,0,3,10,10,'#dbd2fb','#a692de','#bfb0ee');
    box(x+9,y+21,9,22,14,3,...shades);
    box(x+9,y+33,10,22,3,15,...shades);
  };
  for (let row=0;row<3;row++) {
    for (let col=0;col<4;col++) {
      const paper = (row+col)%3===0 ? '#f9cc80' : row===col ? '#77d7c2' : null;
      desk(5 + col*54 + (col>1?19:0), 21+row*53, (col+row)%2===0,paper);
    }
  }
  const mask = ctx.createLinearGradient(0,0,550,0);
  mask.addColorStop(0,'#f6f6fb'); mask.addColorStop(.27,'#f6f6fb00');
  mask.addColorStop(.77,'#f6f6fb00'); mask.addColorStop(1,'#f6f6fb');
  ctx.fillStyle = mask;
  ctx.fillRect(0,0,550,160);
  const fade = ctx.createLinearGradient(0,0,0,160);
  fade.addColorStop(0,'#f6f6fb'); fade.addColorStop(.12,'#f6f6fb00');
  fade.addColorStop(.89,'#f6f6fb00'); fade.addColorStop(1,'#f6f6fb');
  ctx.fillStyle = fade;
  ctx.fillRect(0,0,550,160);
}
classroom();
