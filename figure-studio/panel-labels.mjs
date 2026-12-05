import {bounds,objectBounds,selectionUnits,makeObject,mm,uid,clone,TEXT_MODES} from './model.mjs?v=label-tables-1';
import {hasTexMath} from './tex.mjs?v=panel-label-tex-v0737-1';

import {readPanelLabelContent,writePanelLabelContent} from './panel-label-content.mjs?v=panel-content-v0735-1';
import {panelNumbering,numberedLabel,sequenceLabel} from './panel-numbering.mjs?v=panel-labels-v0723-1';
export const PANEL_LABEL_STYLES=['grouped','alpha','branch-number','branch-roman','number','custom','none'];
export function panelLabelText(index,style='alpha',values={}){return numberedLabel(index-1,panelNumbering(style,values));}

function rowOrder(items){
 // Read across a row, then down. Slightly uneven tops still belong to one row.
 const rows=[];
 for(const item of items.sort((a,b)=>a.box.y-b.box.y||a.box.x-b.box.x)){
  const row=rows.find(row=>Math.abs(item.box.y-row.y)<=Math.min(item.box.h,row.h)*.4);
  if(row){row.items.push(item);row.h=Math.min(row.h,item.box.h);}else rows.push({y:item.box.y,h:item.box.h,items:[item]});
 }
 return rows.flatMap(row=>row.items.sort((a,b)=>a.box.x-b.box.x));
}

/** Each outer group consumes one letter, based on its images' frames. */
export function panelLabelUnits(doc,ids,{scope='selection',getFrame=()=>null}={}){
 const targets=scope==='all'?doc.objects.map(object=>object.id):ids;
 return rowOrder(selectionUnits(doc,targets).flatMap(unit=>{
  const images=rowOrder(unit.filter(object=>object.type==='image').map(object=>({object,box:getFrame(object)||objectBounds(object)})));
  if(!images.length)return [];
  const box=bounds(images.map(image=>image.box));
  return [{unit,images,box}];
 }));
}

/** Share numbering and existing label selection between preview and apply. */
export function panelLabelAssignments(doc,units,{style='grouped',start=1,numbering={}}={}){
 const byImage=new Map(),byGroup=new Map(),liveImages=new Set(doc.objects.filter(object=>object.type==='image').map(object=>object.id));
 const lockedGroups=new Set(doc.objects.filter(object=>object.locked).map(object=>object.groupId).filter(Boolean));
 const plans=units.map(entry=>({...entry,previous:[]}));
 for(const plan of plans){
  for(const {object} of plan.images)byImage.set(object.id,plan);
  if(plan.unit[0].groupId)byGroup.set(plan.unit[0].groupId,plan);
 }
 for(const label of doc.objects){
  if(label.type!=='text'||!label.panelLabel||label.locked||lockedGroups.has(label.groupId))continue;
  const plan=liveImages.has(label.panelLabelTargetId)?byImage.get(label.panelLabelTargetId):byGroup.get(label.groupId);
  plan?.previous.push(label);
 }
 return plans.map((plan,index)=>{
  const {images,previous}=plan,first=images[0].object;
  if(style==='none')return {...plan,labels:[]};
  const branches=style==='grouped'&&images.length>1;
  const parent=style==='grouped'?sequenceLabel(index,'alphabet',start):null;
  const legacy=previous.filter(label=>!liveImages.has(label.panelLabelTargetId));
  const prior=new Map();
  for(const label of previous)if(liveImages.has(label.panelLabelTargetId)&&!prior.has(label.panelLabelTargetId))prior.set(label.panelLabelTargetId,label);
  // Older labels know their group but have no image ID. When labeled images
  // were grouped later, their shared inner group still identifies the caption.
  if(branches)for(const {object} of images){
   const inner=object.groupStack?.[0];
   if(!inner||prior.has(object.id))continue;
   const index=legacy.findIndex(label=>label.groupStack?.[0]===inner);
   if(index>=0)prior.set(object.id,legacy.splice(index,1)[0]);
  }
  const labels=(branches?images:[{object:first,box:plan.box}]).map(({object:target,box},branch)=>({
   target,box,text:branches?`(${parent}-${branch+1})`:parent?`(${parent})`:panelLabelText(index+1,style,{...numbering,start}),
   previous:prior.get(target.id)??(branches?legacy.shift():legacy[0]??previous[0])
  }));
  return {...plan,labels};
 });
}

export function placePanelLabel(label,box,{anchor,gap},measureText=()=>null){
 const outside=anchor.startsWith('outside-'),above=anchor.includes('top'),right=anchor.endsWith('right');
 label.x=anchor.endsWith('center')?box.x+(box.w-label.w)/2:
  right?box.x+box.w-label.w-(outside?0:gap):box.x+(outside?0:gap);
 if(!outside)label.y=above?box.y+gap:box.y+box.h-label.h-gap;
 else if(!above)label.y=box.y+box.h+gap;
 else if(hasTexMath(label))label.y=box.y-label.h-Math.min(box.w,box.h)*.003-gap;
 else{
  // Match MiFiTo's tight glyph spacing above a panel.
  const {fontSize}=label,lines=label.text.replace(/\r\n?/g,'\n').split('\n');
  const metrics=measureText(lines.at(-1),label);
  const ascent=Number.isFinite(metrics?.actualBoundingBoxAscent)?metrics.actualBoundingBoxAscent:fontSize*.75;
  const descent=Number.isFinite(metrics?.actualBoundingBoxDescent)?metrics.actualBoundingBoxDescent:fontSize*.2;
  const bottom=fontSize*.95+descent+Math.max(0,fontSize-ascent-descent)+(lines.length-1)*fontSize*1.25;
  label.y=box.y-bottom-Math.min(box.w,box.h)*.003-gap;
 }
 if(!Number.isFinite(label.x)||!Number.isFinite(label.y)||Math.abs(label.x)>1e6||Math.abs(label.y)>1e6)throw Error('ラベルを配置できる範囲を超えています。');
 label.panelLabelPlacement={anchor,gap};
}

/** Labels are ordinary editable text; group membership makes them travel with panels. */
export function applyPanelLabels(doc,ids,{scope='selection',style='grouped',start=1,numbering={},subtext,textMode,fontSize=9,bold=false,gap=0,position='outside'}={},fitText=()=>{},measureText=()=>null,getFrame=()=>null){
 if(!PANEL_LABEL_STYLES.includes(style)||!Number.isSafeInteger(start)||start<1||start>9999||!Number.isFinite(fontSize)||fontSize<1||fontSize>1000||!Number.isFinite(gap)||gap<0||gap>mm(100)||!['outside','inside'].includes(position))throw Error('ラベルの設定を確認してください。');
 if(subtext!==undefined&&(typeof subtext!=='string'||subtext.length>100000))throw Error('補足テキストを確認してください。');
 if(textMode!==undefined&&!TEXT_MODES.includes(textMode))throw Error('文字の入力形式が不正です。');
 const targets=panelLabelUnits(doc,ids,{scope,getFrame});
 if(!targets.length)throw Error('固定されていない画像または画像グループを選択してください。');
 const removed=new Set(),plans=panelLabelAssignments(doc,targets,{style,start,numbering}).map(({unit,previous,labels})=>{
  previous.forEach(label=>removed.add(label.id));
  const groupId=unit[0].groupId||(labels.length?uid():null);
  const placed=labels.map(({target,box,text,previous})=>{
   const label=previous?clone(previous):makeObject('text');
   Object.assign(label,{panelLabel:true,panelLabelTargetId:target.id,groupId,x:box.x,y:box.y,w:mm(9),h:fontSize*1.25+2,rotation:0,flipX:false,flipY:false,textMode:textMode??label.textMode??'auto',fontSize,bold,textAlign:'left',locked:false});
   if(labels.length>1&&target.groupStack?.length)label.groupStack=[...target.groupStack];else delete label.groupStack;
   writePanelLabelContent(label,{text,subtext:subtext??(previous?readPanelLabelContent(previous).subtext:''),parentheses:text.startsWith('(')&&text.endsWith(')')});
   if(!previous)Object.assign(label,{fill:'#000000',stroke:'none',fontFamily:'Arial'});
   fitText(label);
   placePanelLabel(label,box,{anchor:position==='inside'?'top-left':'outside-top-left',gap},measureText);
   return label;
  });
  return {unit,groupId,labels:placed};
 });
 const labels=plans.flatMap(plan=>plan.labels);
 if(doc.objects.length-removed.size+labels.length>3000)throw Error('オブジェクトは3000個までです。');
 // Commit only after every destination and option has been checked.
 for(const {unit,groupId,labels}of plans)if(labels.length)for(const object of unit)if(!object.groupId)object.groupId=groupId;
 doc.objects=doc.objects.filter(object=>!removed.has(object.id));
 doc.objects.push(...labels);
 return {count:style==='none'?removed.size:labels.length,ids:[...plans.flatMap(plan=>plan.unit.filter(object=>!removed.has(object.id)).map(object=>object.id)),...labels.map(label=>label.id)]};
}
