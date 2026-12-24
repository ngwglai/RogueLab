import type Phaser from "phaser";

// The atlas lives outside Phaser. Only the vector operations used by player effects
// are forwarded to the preview canvas, in battle coordinates.
export function previewBrush05(ctx:CanvasRenderingContext2D){
  const color=(rgb:number,a:number)=>"rgba("+[(rgb>>16)&255,(rgb>>8)&255,rgb&255,a].join(",")+")";
  const brush={
    lineStyle(w:number,rgb:number,a=1){ctx.strokeStyle=color(rgb,a);ctx.lineWidth=w;return this;},
    fillStyle(rgb:number,a=1){ctx.fillStyle=color(rgb,a);return this;},
    beginPath(){ctx.beginPath();return this;},
    closePath(){ctx.closePath();return this;},
    strokePath(){ctx.stroke();return this;},
    fillPath(){ctx.fill();return this;},
    lineTo(x:number,y:number){ctx.lineTo(x,y);return this;},
    moveTo(x:number,y:number){ctx.moveTo(x,y);return this;},
    arc(x:number,y:number,r:number,a:number,b:number,ccw=false){ctx.arc(x,y,Math.max(0,r),a,b,ccw);return this;},
    lineBetween(x:number,y:number,u:number,v:number){return this.beginPath().moveTo(x,y).lineTo(u,v).strokePath();},
    strokeCircle(x:number,y:number,r:number){return this.beginPath().arc(x,y,r,0,Math.PI*2).strokePath();},
    fillCircle(x:number,y:number,r:number){return this.beginPath().arc(x,y,r,0,Math.PI*2).fillPath();},
    fillTriangle(x:number,y:number,u:number,v:number,s:number,t:number){
      return this.beginPath().moveTo(x,y).lineTo(u,v).lineTo(s,t).closePath().fillPath();
    }
  };
  return brush as unknown as Phaser.GameObjects.Graphics;
}
