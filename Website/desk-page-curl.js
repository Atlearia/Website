// All distances are in the book mesh's local space. The bend is a circular
// arc tangent to the untouched paper at one end and the folded flap at the other.
function preferredRadius(corner, x, y, travel) {
  const width=Math.abs(corner.x);
  const remaining=Math.hypot(x+corner.x,y-corner.y);
  const span=Math.min(travel,remaining);
  const angle=Math.PI/2*Math.min(1,span/width);
  return Math.min(.25*width*Math.sin(angle),.86*span/Math.PI);
}

export function makeFold(corner, target, direction, bottom, top) {
  const dx = corner.x - target.x;
  const dy = corner.y - target.y;
  const distance = Math.hypot(dx,dy);
  const nx = distance ? dx/distance : direction;
  const ny = distance ? dy/distance : 0;
  const width = Math.abs(corner.x);
  const progress = Math.max(0, Math.min(1, direction*dx/(2*width)));
  const pin = Math.min(nx*corner.x + ny*(corner.y-bottom), nx*corner.x + ny*(corner.y-top));
  const radius = Math.max(0,Math.min(
    preferredRadius(corner,target.x,target.y,distance),
    (2*pin-distance)/Math.PI
  ));
  const crease = nx*corner.x + ny*corner.y - (distance+Math.PI*radius)/2;
  return {nx,ny,radius,crease,progress};
}

export function constrainTip(point,corner,bottom,top) {
  // The two ends of the spine anchor the sheet. A corner cannot stretch
  // farther from either anchor than it was on the resting page.
  for (const y of [bottom,top]) {
    const reach=Math.hypot(corner.x,corner.y-y);
    const length=Math.hypot(point.x,point.y-y);
    if (length>reach) {
      point.x*=reach/length;
      point.y=y+(point.y-y)*reach/length;
    }
  }
  // On the exact reach boundary a folded sheet has no room for its bend:
  // the flap lies on top of itself. Keep the horizontal turn distance and
  // ease off only the excess diagonal pull until both anchors allow an arc.
  const width=Math.abs(corner.x);
  point.x=Math.max(-width,Math.min(width,point.x));
  const dx=corner.x-point.x;
  const across=dx*(corner.x+point.x);
  const desiredY=point.y;
  function hasBendRoom(y) {
    const dy=y-corner.y, travel=Math.hypot(dx,dy);
    // Difference of squared distances to the limiting end of the binding.
    const anchor=dy>0?bottom:top;
    const slack=across-dy*(y+corner.y-2*anchor);
    return slack>=Math.PI*.65*preferredRadius(corner,point.x,y,travel)*travel;
  }
  if (!hasBendRoom(desiredY)) {
    let allowed=corner.y, blocked=desiredY;
    for (let i=0;i<18;i++) {
      const mid=(allowed+blocked)/2;
      if (hasBendRoom(mid)) allowed=mid;
      else blocked=mid;
    }
    point.y=allowed;
  }
  return point;
}

export function surfaceHeight(x,y,rest,columns,rows,width) {
  const sheet=x<0?rest.left:rest.right;
  const col=Math.min(columns-1,Math.abs(x)/width*(columns-1));
  const c=Math.min(columns-2,Math.floor(col)), u=col-c;
  const bottom=3*c, top=3*((rows-1)*columns+c);
  const low=sheet[bottom+1]*(1-u)+sheet[bottom+4]*u;
  const high=sheet[top+1]*(1-u)+sheet[top+4]*u;
  const row=Math.max(0,Math.min(rows-1,(y-low)/(high-low)*(rows-1)));
  const r=Math.min(rows-2,Math.floor(row)), v=row-r;
  const a=3*(r*columns+c)+2, b=a+3*columns;
  return (sheet[a]*(1-u)+sheet[a+3]*u)*(1-v)+(sheet[b]*(1-u)+sheet[b+3]*u)*v;
}

// In contact, the leaf follows the uneven stack. Once clear of the stack,
// the free flap belongs to the tangent plane of the curl. Continuing to
// sample the spine under a raised flap engraves a second gutter into it.
export function liftedHeight(x,y,lift,rest,columns,rows,width,freePlane) {
  const t=Math.min(1,lift/(width*.20));
  const contact=1-t*t*(3-2*t);
  const base=contact===0?freePlane:
    freePlane+contact*(surfaceHeight(x,y,rest,columns,rows,width)-freePlane);
  return base+lift+.00016;
}

export function curlPositions(positions,source,fold,rest,columns,rows,width,freePlane) {
  const {nx,ny,radius,crease}=fold, arc=Math.PI*radius;
  for (let k=0;k<source.length;k+=3) {
    const x=source[k],y=source[k+1],s=x*nx+y*ny-crease;
    if (s<=0) {
      positions[k]=x; positions[k+1]=y; positions[k+2]=source[k+2]+.00016;
      continue;
    }
    let displacement, height;
    if (s<arc) {
      const angle=s/radius;
      displacement=radius*Math.sin(angle)-s;
      height=radius*(1-Math.cos(angle));
    } else {
      displacement=arc-2*s;
      height=2*radius;
    }
    const px=x+nx*displacement, py=y+ny*displacement;
    positions[k]=px; positions[k+1]=py;
    positions[k+2]=liftedHeight(px,py,height,rest,columns,rows,width,freePlane);
  }
}
