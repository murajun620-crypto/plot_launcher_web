import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setPlotProjectFont} from '../studio-plot-fonts.mjs';
import {parseProject} from '../state.js';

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

test('Studio sets the requested point size in Plot axes, legends, trend equations and text annotations',async()=>{
 const project=JSON.parse(await readFile(new URL('../samples/polishing-rate.plotproject',import.meta.url),'utf8'));
 const config=project.settings;
 config.axes.fontScale=1.5;
 config.annotations=[{type:'text',text:'before',font_size:9},{type:'line',line_width:1}];
 config.series[0].legendFontSize=7;
 config.options.legendEntries={model:{fontSize:8},data:{fontSize:''}};
 project.workspace.sharedSettings=structuredClone(config);
 project.workspace.sheetSettings=[{sheetIndex:0,settings:structuredClone(config)}];
 const changed=setPlotProjectFont(project,'Liberation Sans',12.5);
 const reopened=parseProject(JSON.parse(JSON.stringify(changed)));
 for(const settings of [reopened.settings,reopened.workspace.sharedSettings,reopened.workspace.sheetSettings[0].settings]){
  const {fontScale,labelFontScale,tickFontScale,legendFontScale}=settings.axes;
  for(const size of [8*fontScale*labelFontScale,7*fontScale*tickFontScale,7*fontScale*legendFontScale,settings.series[0].trendFontSize*fontScale]){
   assert.ok(Math.abs(size-12.5)<1e-10);
  }
  assert.equal(settings.series[0].legendFontSize,12.5);
  assert.equal(settings.options.legendEntries.model.fontSize,12.5);
  assert.equal(settings.options.legendEntries.data.fontSize,'');
  assert.equal(settings.annotations[0].font_size,12.5);
  assert.deepEqual(settings.annotations[1],{type:'line',line_width:1});
 }
 assert.equal(config.axes.fontScale,1.5);
 assert.equal(config.annotations[0].font_size,9);
});
