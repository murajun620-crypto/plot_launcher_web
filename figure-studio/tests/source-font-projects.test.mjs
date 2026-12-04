import test from 'node:test';
import assert from 'node:assert/strict';
import {groupFontSaves,linkedFontProjects} from '../source-font-projects.mjs';

function entry(id,signature,projectId='file-a'){
 return {app:'plot',name:'map.plotproject',asset:{id,pendingFontSave:{projectId,signature}},references:[]};
}

test('plot and colorbar previews with equivalent settings share a single native save',()=>{
 const plot=entry('plot','matching'),colorbar=entry('bar','matching'),copy=entry('copy','matching','file-b');
 assert.deepEqual(groupFontSaves([plot,colorbar,copy]),[[plot,colorbar],[copy]]);
 assert.throws(()=>groupFontSaves([plot,entry('older','different')]),/保存内容が複数/);
});

test('scoping to a Figure finds its associated sources while the whole book finds all references',()=>{
 const asset={id:'project',name:'native.mifito'},assets=new Map([[asset.id,asset]]);
 const image=id=>({id,type:'image',source:{app:'mifito',assetId:asset.id,name:asset.name}});
 const figures=[{id:'top',objects:[image('first')]},{id:'bottom',objects:[image('second')]}];
 assert.equal(linkedFontProjects(figures,assets,'bottom')[0].references[0].panel.id,'second');
 assert.deepEqual(linkedFontProjects(figures,assets)[0].references.map(ref=>ref.panel.id),['first','second']);
});
