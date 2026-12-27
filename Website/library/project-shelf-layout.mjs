export const DIMENSIONS=Object.freeze({width:.34,height:.49,thickness:.108});
export const CAPACITY=24;
export const IMAGE={width:1536,height:1024,unit:400,originY:1000};
// Both bays have the same book height, thickness, pitch and front plane.
export function uniformSlots(count){
 if(!Number.isInteger(count)||count<0||count>CAPACITY)throw RangeError('A shelf set holds 0–24 books.');
 const rows=count>12?[Math.ceil(count/2),Math.floor(count/2)]:[count];
 return rows.flatMap((n,row)=>Array.from({length:n},(_,i)=>{
  const px=706+(i-(n-1)/2)*46,foot=row===0?528:780;
  return {x:(px-768)/400,y:(1000-foot)/400+DIMENSIONS.height/2,z:0,px,foot,row,width:43.2,height:196};
 }));
}
