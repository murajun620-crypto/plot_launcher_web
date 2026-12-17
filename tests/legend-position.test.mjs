import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSeries, defaultAxes, makeSettings, restoreSettings, shiftCoordinate } from '../state.js';

const source = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end));
function setup() {
  const config = {axes:defaultAxes(), series:[createSeries(0,1,'Signal',0)], plotType:'General', options:{}};
  config.axes.legendPosition='lower left';
  const fields = ['legendX','legendY'].map(axis => ({dataset:{axis}, value:''}));
  const geometry = {axes:[.125,.125,.5,.5]};
  const group = {id:'legend',kind:'legend',box:[.125,.375,.25,.125]};
  const individual = {id:'legend-item-0',kind:'legend',seriesIndex:0,box:group.box};
  const deps = ['config','figureResult','shiftCoordinate','$$'];
  const {movePlotObjects:move,resetLegendPositions:reset} = Function(...deps, [
    section('function legendEntryState(', 'function plotObjects('),
    section('function objectState(', 'function syncObjectLayout('),
    section('function syncLegendPositionInputs(', 'function restoreLegendItems('),
    'return {movePlotObjects,resetLegendPositions};',
  ].join('\n'))(config,{geometry},shiftCoordinate,()=>fields);
  return {config,fields,group,individual,move,reset};
}

test('dragging a grouped legend commits finite coordinates to the controls and saved settings', () => {
  const {config,fields,group,move,reset} = setup();
  move([{id:group.id,dx:.125,dy:-.125}],[group]);
  assert.equal(config.axes.legendPosition,'lower left');
  assert.deepEqual([config.axes.legendX,config.axes.legendY],['0.5','0.625']);
  assert.deepEqual(fields.map(field=>field.value),['0.5','0.625']);
  const meta = {filename:'trace.csv',sheets:['Sheet1'],sheetIndex:0,columns:[{name:'Distance'},{name:'Signal'}]};
  const saved = JSON.parse(JSON.stringify(makeSettings(config,meta,1)));
  const restored = restoreSettings(saved,meta);
  assert.deepEqual([restored.axes.legendX,restored.axes.legendY],['0.5','0.625']);
  reset(null,'upper right');
  assert.deepEqual([config.axes.legendPosition,config.axes.legendX,config.axes.legendY],['upper right','','']);
  assert.deepEqual(fields.map(field=>field.value),['','']);
});

test('individual legend coordinates remain numeric and rejected moves leave the previous state intact', () => {
  const {config,group,individual,move} = setup();
  move([{id:individual.id,dx:.125,dy:-.125}],[individual]);
  assert.deepEqual([config.series[0].legendX,config.series[0].legendY],[.5,.625]);
  const before = structuredClone(config);
  assert.throws(()=>move([
    {id:individual.id,dx:.25,dy:-.25},
    {id:group.id,dx:NaN,dy:0},
  ],[individual,group]),/移動後の座標/);
  assert.deepEqual(config,before);
});
