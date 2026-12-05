import test from 'node:test';
import assert from 'node:assert/strict';
import {makeObject,newDocument,validateDocument} from '../model.mjs';
import {placePanelLabel} from '../panel-labels.mjs';
import {studioPanelLabelRows} from '../studio-label-table.mjs';
import {canvasFrame} from '../canvas-sizing.mjs';

test('Studio label rows show all labels and prefer explicit image links over the containing group',()=>{
 const imageA=makeObject('image',{id:'image-a',groupId:'group-a'});
 const imageB=makeObject('image',{id:'image-b',groupId:'group-a'});
 const title=makeObject('text',{panelLabel:true,panelLabelTargetId:imageA.id,groupId:'group-a'});
 const supplemental=makeObject('text',{panelLabel:true,panelLabelTargetId:imageA.id,groupId:'group-a'});
 const other=makeObject('text',{panelLabel:true,panelLabelTargetId:imageB.id,groupId:'group-a'});
 const legacy=makeObject('text',{panelLabel:true,groupId:'group-a'});
 const loose=makeObject('text',{panelLabel:true});
 const rows=studioPanelLabelRows({objects:[imageA,imageB,title,supplemental,other,legacy,loose]});
 assert.deepEqual(rows.map(row=>row.labels),[[title,supplemental,legacy],[other],[loose]]);
});

test('a detailed placement and background validate and a hidden label is excluded from the automatic canvas',()=>{
 const figure=newDocument(),image=makeObject('image',{x:60,y:60,w:90,h:70});
 const label=makeObject('text',{panelLabel:true,panelLabelTargetId:image.id,w:40,h:15,
  panelLabelBackground:{visible:true,color:'#123456',opacity:.75}});
 placePanelLabel(label,{x:60,y:60,w:90,h:70},{anchor:'outside-bottom-right',gap:4});
 assert.deepEqual([label.x,label.y],[110,134]);
 figure.objects=[image,label];
 figure.canvasSizing={width:'auto',height:'auto',margin:0};
 const visible=canvasFrame(figure);
 label.panelLabelHidden=true;
 const reopened=validateDocument(figure);
 assert.deepEqual(reopened.objects[1].panelLabelPlacement,{anchor:'outside-bottom-right',gap:4});
 assert.deepEqual(reopened.objects[1].panelLabelBackground,{visible:true,color:'#123456',opacity:.75});
 assert.ok(canvasFrame(reopened).height<visible.height);
});
