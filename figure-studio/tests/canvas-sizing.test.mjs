import test from 'node:test';
import assert from 'node:assert/strict';
import {canvasFrame,DEFAULT_CANVAS_MARGIN} from '../canvas-sizing.mjs';
import {makeObject,newDocument,validateDocument} from '../model.mjs';

const image=makeObject('image',{x:-40,y:45,w:100,h:60});
const label=makeObject('text',{x:-45,y:10,w:35,h:20,panelLabel:true});
const doc=(objects,sizing)=>({...newDocument(),objects,...(sizing?{canvasSizing:sizing}:{})});

test('legacy and blank canvases retain their stored dimensions',()=>{
 const figure=doc([image,label]);
 const fixed={x:0,y:0,width:figure.width,height:figure.height};
 assert.deepEqual(canvasFrame(validateDocument(figure)),fixed);
 assert.deepEqual(canvasFrame(doc([],{width:'auto',height:'auto'})),fixed);
});

test('each automatic axis tracks visible art and the fixed axis retains its own size and origin',()=>{
 const figure=doc([image,label],{width:'fixed',height:'auto',x:-20,margin:5});
 assert.deepEqual(canvasFrame(figure),{x:-20,y:5,width:figure.width,height:105});
 assert.deepEqual(canvasFrame(figure,{showPanelLabels:false}),{x:-20,y:40,width:figure.width,height:70});
 figure.canvasSizing.width='auto';
 assert.deepEqual(canvasFrame(figure),{x:-50,y:5,width:115,height:105});
 assert.deepEqual(figure.objects,[image,label]);
 figure.canvasSizing.height='fixed';
 assert.deepEqual(canvasFrame(figure),{x:-50,y:0,width:115,height:figure.height});
 assert.deepEqual(canvasFrame(validateDocument(JSON.parse(JSON.stringify(figure)))),canvasFrame(figure));
});

test('rotated outlines and arrowheads are covered even when the margin is zero',()=>{
 const rectangle=makeObject('rect',{x:0,y:10,w:100,h:50,strokeWidth:10,rotation:90});
 const arrow=makeObject('arrow',{x:0,y:100,w:30,h:0,strokeWidth:8,arrowEndStyle:'oval'});
 const sizing={width:'auto',height:'auto',margin:0};
 const rectangleFrame=canvasFrame(doc([rectangle],sizing));
 assert.ok(Math.abs(rectangleFrame.x-20)<1e-6);
 assert.ok(Math.abs(rectangleFrame.y+20)<1e-6);
 const frame=canvasFrame(doc([rectangle,arrow],sizing));
 assert.ok(frame.y+frame.height>110);
 assert.ok(frame.x<=0);
});

test('automatic padding starts at 5 mm and invalid saved rules are rejected',()=>{
 assert.equal(canvasFrame(doc([image],{width:'auto',height:'auto'})).x,image.x-DEFAULT_CANVAS_MARGIN);
 assert.throws(()=>validateDocument(doc([image],{width:'auto',height:'fixed',margin:-1})),/キャンバス/);
});
