import {objectBounds,mm} from './model.mjs?v=label-tables-1';
import {arrowGeometry} from './arrowheads.mjs';

export const DEFAULT_CANVAS_MARGIN=mm(5);

function inkBounds(object){
 const box=objectBounds(object);
 if(object.type==='image'||!object.stroke||object.stroke==='none'||object.stroke==='transparent'||object.strokeTransparency===100||!(object.strokeWidth>0))return box;
 const outline=object.type==='text'&&object.strokeAlignment==='outside'?object.strokeWidth:object.strokeWidth/2;
 let left=box.x-outline,top=box.y-outline,right=box.x+box.w+outline,bottom=box.y+box.h+outline;
 if(object.type==='line'||object.type==='arrow'){
  const rotation=(object.rotation||0)*Math.PI/180,c=Math.cos(rotation),s=Math.sin(rotation),cx=object.w/2,cy=object.h/2;
  for(const head of arrowGeometry(object).heads){
   const angle=head.angle*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle),padding=head.style==='open'?object.strokeWidth/2:0;
   for(const x of [-head.length,0])for(const y of [-head.width/2,head.width/2]){
    const dx=(head.x+x*cos-y*sin-cx)*(object.flipX?-1:1),dy=(head.y+x*sin+y*cos-cy)*(object.flipY?-1:1);
    const px=object.x+cx+dx*c-dy*s,py=object.y+cy+dx*s+dy*c;
    left=Math.min(left,px-padding);right=Math.max(right,px+padding);
    top=Math.min(top,py-padding);bottom=Math.max(bottom,py+padding);
   }
  }
 }
 return {x:left,y:top,w:right-left,h:bottom-top};
}

/** Shrink or expand the paper while keeping the objects in document coordinates. */
export function canvasFrame(figure,{showPanelLabels=true}={}){
 const sizing=figure.canvasSizing;
 const frame={x:sizing?.x??0,y:sizing?.y??0,width:figure.width,height:figure.height};
 if(sizing?.width!=='auto'&&sizing?.height!=='auto')return frame;
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const object of figure.objects){
  if(object.opacity===0||object.panelLabel&&(!showPanelLabels||object.panelLabelHidden))continue;
  const box=inkBounds(object);
  left=Math.min(left,box.x);right=Math.max(right,box.x+box.w);
  top=Math.min(top,box.y);bottom=Math.max(bottom,box.y+box.h);
 }
 if(left===Infinity)return frame;
 const margin=sizing.margin??DEFAULT_CANVAS_MARGIN;
 if(sizing.width==='auto'){frame.x=left-margin;frame.width=Math.max(mm(10),right-left+2*margin);}
 if(sizing.height==='auto'){frame.y=top-margin;frame.height=Math.max(mm(10),bottom-top+2*margin);}
 return frame;
}

export const canvasViewBox=({x,y,width,height})=>`${x} ${y} ${width} ${height}`;
