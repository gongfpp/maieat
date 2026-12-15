type Brush = CanvasRenderingContext2D;

export function checkMark(ctx: Brush, x: number, y: number, radius: number, ink: string, dot: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius / 18, radius / 18);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.arc(0, 0, 18, -.38, 5.35);
  ctx.moveTo(-8, 0);
  ctx.lineTo(-2, 6);
  ctx.lineTo(9, -6);
  ctx.stroke();
  ctx.fillStyle = dot;
  ctx.beginPath();
  ctx.arc(15, -11, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// The same pressing is used on the catalog sleeve and the exported artwork.
export function vinyl(ctx: Brush, x: number, y: number, radius: number, label: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius / 150, radius / 150);
  function circle(r: number, fill?: string | CanvasGradient) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 2 * Math.PI);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    } else ctx.stroke();
  }
  circle(150, "#061517");
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#c2ffea80";
  circle(149);
  for (let r = 144; r > 54; r -= 2.5) {
    ctx.strokeStyle = r % 15 === 9 ? "#c7f8ff4a" : "#8fe1d42d";
    circle(r);
  }
  if (ctx.createConicGradient) {
    const shine = ctx.createConicGradient(-1.4, 0, 0);
    for (const start of [0, .5]) {
      shine.addColorStop(start, "#a4ffd600");
      shine.addColorStop(start + .065, "#c2f8ec66");
      shine.addColorStop(start + .11, "#82d1ec27");
      shine.addColorStop(start + .19, "#9ad2e000");
      shine.addColorStop(start + .32, "#d2e7ff26");
      shine.addColorStop(start + .36, "#accffc05");
    }
    circle(146, shine);
  }
  circle(48, label);
  ctx.strokeStyle = "#09222466";
  circle(43);
  checkMark(ctx, 0, 0, 26, "#10362e", "#f26447");
  ctx.restore();
}
