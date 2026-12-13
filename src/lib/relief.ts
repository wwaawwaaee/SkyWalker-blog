// The ink portrait stays on a rigid plane. Project the orbit separately in front of it.
export function relief(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  const print = canvas.parentElement!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let yaw=0, pitch=0, xGoal=0, yGoal=0, frame=0;
  ctx.translate(180,180);
  ctx.scale(2,2);

  function draw() {
    print.style.setProperty('--rx', -pitch*17+'deg');
    print.style.setProperty('--ry', yaw*17+'deg');
    ctx.clearRect(-90,-90,180,180);
    const nodes = Array.from({length:8},(_,i)=>{
      const t=i*Math.PI/4+yaw;
      const x=68*Math.cos(t), y=68*Math.sin(t), z=40*Math.sin(3*t);
      return {x:x*Math.cos(yaw)+z*Math.sin(yaw),y:y*Math.cos(pitch)+z*Math.sin(pitch),z};
    });
    ctx.lineWidth=1;
    ctx.strokeStyle='#ffffff83';
    ctx.beginPath();
    ctx.arc(0,0,75,0,2*Math.PI);
    for(let i=0;i<nodes.length;i++) {
      for(const step of [1,3]) {
        const other=nodes[(i+step)%nodes.length];
        ctx.moveTo(nodes[i].x,nodes[i].y);
        ctx.lineTo(other.x,other.y);
      }
    }
    ctx.stroke();
    for(const {x,y,z} of nodes) {
      ctx.beginPath();
      ctx.arc(x,y,3+z*.025,0,2*Math.PI);
      ctx.fillStyle='#fff';
      ctx.fill();
    }
    ctx.save();
    ctx.beginPath();
    ctx.arc(0,0,27,0,2*Math.PI);
    ctx.fillStyle='#fafafa';
    ctx.fill();
    ctx.clip();
    ctx.beginPath();
    ctx.arc(14+22*yaw,-9+pitch*25,26,0,2*Math.PI);
    ctx.fillStyle='#101012';
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(75*Math.cos(yaw*3+.5),75*Math.sin(yaw*3+.5),6,0,2*Math.PI);
    ctx.fillStyle='#bd1230';
    ctx.fill();
  }
  draw();
  function update() {
    yaw+=(xGoal-yaw)*.16;pitch+=(yGoal-pitch)*.16;
    frame=0;
    if(Math.abs(xGoal-yaw)+Math.abs(yGoal-pitch)>.001) frame=requestAnimationFrame(update);
    else {yaw=xGoal;pitch=yGoal;}
    draw();
  }
  function point(x:number,y:number) {
    xGoal=x*.51;yGoal=y*.32;
    if(reduced.matches) { yaw=xGoal;pitch=yGoal; }
    if(!frame) frame=requestAnimationFrame(update);
  }
  const button=canvas.closest('button')!;
  let start: {x:number;y:number}|null=null, drag=false;
  button.onpointerdown=e=>{
    start={x:e.clientX,y:e.clientY};drag=false;
    button.setPointerCapture(e.pointerId);
  };
  button.onpointermove=e=>{
    const rect=button.getBoundingClientRect();
    if(start && Math.hypot(e.clientX-start.x,e.clientY-start.y)>7) drag=true;
    if((start && drag) || (!start && !reduced.matches)) {
      const clamp=(v:number)=>Math.max(-1,Math.min(1,v));
      point(clamp(2*(e.clientX-rect.left)/rect.width-1),clamp(2*(e.clientY-rect.top)/rect.height-1));
    }
  };
  button.onpointerleave=()=>{ if(!start) point(0,0); };
  button.onpointercancel=()=>{start=null;point(0,0);};
  button.onpointerup=e=>{start=null;if(e.pointerType==='touch')point(0,0);};
  button.addEventListener('click',e=>{
    if(drag && e.detail) e.stopImmediatePropagation();
    drag=false;
  },true);
}
