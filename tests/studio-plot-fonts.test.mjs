import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setPlotProjectFont} from '../studio-plot-fonts.mjs';

test('Studio changes Plot axes and text fonts across saved, shared and individual settings',async()=>{
 const project=JSON.parse(await readFile(new URL('../samples/polishing-rate.plotproject',import.meta.url),'utf8'));
 const addText=settings=>({...structuredClone(settings),annotations:[{type:'text',text:'before',font_family:'Georgia',font_size:9,bold:true},{type:'line',line_width:1}]});
 project.settings=addText(project.settings);
 project.workspace.sharedSettings=addText(project.settings);
 project.workspace.sheetSettings=[{sheetIndex:0,settings:addText(project.settings)}];
 const changed=setPlotProjectFont(project,'Noto Sans JP');
 for(const settings of [changed.settings,changed.workspace.sharedSettings,changed.workspace.sheetSettings[0].settings]){
  assert.equal(settings.axes.fontFamily,'Noto Sans JP');
  assert.deepEqual(settings.annotations,[{type:'text',text:'before',font_family:'Noto Sans JP',font_size:9,bold:true},{type:'line',line_width:1}]);
 }
 assert.deepEqual(changed.data,project.data);
 assert.deepEqual(changed.fonts,project.fonts);
 assert.equal(project.settings.annotations[0].font_family,'Georgia');
});
