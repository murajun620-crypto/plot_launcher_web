import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {bounds,objectBounds} from '../model.mjs';

const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
const pointerMove=app.slice(app.indexOf("viewport.addEventListener('pointermove'"),app.indexOf('function endGesture('));

function dragSelection(objects,editorCanvas,canvasSizing,{dx,dy,altKey=false}){
 const initial=structuredClone(objects);
 const gesture={kind:'move',pointerId:1,start:{x:0,y:0},initial,box:bounds(initial),moved:false};
 let listener,redraws=0;
 const environment={
  viewport:{addEventListener(type,callback){assert.equal(type,'pointermove');listener=callback;}},
  doc:{objects,canvasSizing},gesture,editorCanvas,objectBounds,scale:1,showPanelLabels:true,
  selection:objects.map(object=>object.id),svgPoint:event=>({x:event.x,y:event.y}),
  queueFast:()=>redraws++
 };
 new Function(...Object.keys(environment),pointerMove)(...Object.values(environment));
 listener({pointerId:1,x:dx,y:dy,altKey});
 assert.equal(redraws,1);
 return objects.map(({x,y})=>[x,y]);
}

test('dragging a graph snaps to the fixed canvas guides at a nonzero origin',()=>{
 const graph={id:'graph',type:'image',source:{app:'plot'},x:123,y:216,w:20,h:10};
 const canvas={x:100,y:200,width:100,height:120};
 assert.deepEqual(dragSelection([graph],canvas,{width:'fixed',height:'fixed'},{dx:6,dy:33}),[[130,250]]);
});

test('dragging multiple images on an automatic canvas preserves their spacing',()=>{
 const objects=[
  {id:'image',type:'image',x:20,y:10,w:10,h:10},
  {id:'graph',type:'image',source:{app:'plot'},x:45,y:30,w:10,h:10}
 ];
 const canvas={x:10,y:0,width:100,height:100};
 assert.deepEqual(dragSelection(objects,canvas,{width:'auto',height:'auto'},{dx:4,dy:9}),[[24,19],[49,39]]);
});
