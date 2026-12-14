import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  settingsDataSource, restoreImportedSettings, restoreSettings, makeSettings, makeProject, parseProject,
} from '../state.js';

const table = (...names) => ({
  filename:'experiment.xlsx', sheets:['Cover','Results'], sheetIndex:1, headerRow:3,
  columns:names.map((name,index) => ({index,name,numeric:4})),
});
const snapshot = {
  plot_type:'General', xlsx_path:'D:\\measurements\\experiment.xlsx', sheet_index:1, header_row:3,
  preview_legend:false, axes_size_cm:{w:'4',h:'3'}, figure_background:{base:'white',shade:'0',alpha:'0'},
  range_auto:{x:false,y:false}, x_range:{min:'-0.5',max:'10.5'}, y_range:{min:'0',max:'20'},
  axis_labels:{x_text:'Time',x_unit:'min',y_text:'Height',y_unit:'μm'},
  series_items:[
    'x=0: Time | y=1: Measured | draw_mode=scatter | line=blue:5:#56B2FF | scatter=red:6:#E93E31 | linewidth=0.0 | size=15.0 | marker_edge_color=gray | marker_edge_alpha=5 | marker_face_color=red | marker_face_alpha=5 | marker_face_opacity=0.8 | error=none:-1:-1:-1',
    'x=0: Time | y=2: Model | draw_mode=line | line=blue:5:#56B2FF | scatter=auto:5:__AUTO__ | size=0.0 | linewidth=0.7 | error=none:-1:-1:-1',
  ],
  annotations:[
    {id:'arm',type:'segment',coordinate_system:'data',x1:1,y1:2,x2:3,y2:4},
    {id:'__panel_label__',type:'text',coordinate_system:'axes_fraction',text:'(a-2)',x:0,y:1.02},
  ],
};

test('desktop data references expose a basename and keep zero-based sheets and one-based headers', () => {
  for (const xlsx_path of [snapshot.xlsx_path,'/data/experiment.xlsx']) {
    assert.deepEqual(settingsDataSource({...snapshot,xlsx_path}),{
      desktop:true,filename:'experiment.xlsx',sheetIndex:1,headerRow:3,sheet:'',
    });
  }
  for (const invalid of [{sheet_index:-1},{header_row:0},{header_row:1.1},{sheet_index:1001}]) {
    assert.throws(()=>settingsDataSource({...snapshot,...invalid}),/シート番号/);
  }
  assert.throws(()=>settingsDataSource({plot_type:'unknown'}),/未対応/);
  assert.throws(()=>settingsDataSource({format:'plotlauncher-project'}),/設定JSON/);
});

test('unused zero point area is drawable and the desktop graph round trips as a standalone Web project', async () => {
  const meta=table('Time','Measured','Model'), before=structuredClone(snapshot);
  const config=await restoreImportedSettings(snapshot,meta,()=>assert.fail('unexpected palette'));
  assert.deepEqual(config.series.map(s=>s.mode),['scatter','line']);
  assert.equal(config.series[0].markerEdgeColor,'#9A9A9A');
  assert.equal(config.series[0].markerFaceColor,'#F7574A');
  assert.equal(config.series[0].lineWidth,'0.0');
  assert.equal(config.series[1].lineWidth,'0.7');
  assert.ok(config.series[1].markerSize>=1);
  assert.equal(config.axes.xMin,'-0.5');
  assert.equal(config.axes.yUnit,'μm');
  assert.equal(config.axes.legend,false);
  assert.equal(config.axes.transparent,true);
  assert.equal(config.axes.width,'4');
  assert.deepEqual(config.annotations,snapshot.annotations);
  const saved=makeSettings(config,meta,meta.headerRow);
  const project=makeProject(saved,{...meta,bytes:new Uint8Array([1,2]).buffer,selectedSheets:[1]},[],
    {saveName:'experiment',pngDpi:600,view:{zoom:1,x:0,y:0},sections:[]});
  const json=JSON.stringify(project);
  assert.doesNotMatch(json,/xlsx_path|measurements/);
  const opened=parseProject(JSON.parse(json));
  assert.deepEqual(opened.data.selectedSheets,[1]);
  assert.deepEqual(restoreSettings(opened.settings,meta),config);
  assert.equal(settingsDataSource(opened.settings).sheet,'Results');
  assert.deepEqual(snapshot,before);
});

test('Roughness uses the saved column order, blank X heading, paired error bars and logarithmic axis', () => {
  const meta=table('列 1','A','SD A','B','SD B');
  const saved={...snapshot,plot_type:'Roughness',axis_options:{yscale:'log',ylog_format:'decimal',hide_minorticks:true},
    y_range:{min:'0.1',max:'10'},tick_step:{x:'5'},tick_auto:{x:false,y:true},series_items:[
      'x=0: None | y=3: B | draw_mode=line | line=gray:5:#9A9A9A | error=symmetric:4:-1:-1',
      'x=0: None | y=1: A | draw_mode=line+scatter | line=red:5:#F7574A | error=symmetric:2:-1:-1',
    ]};
  const config=restoreSettings(saved,meta);
  assert.deepEqual(config.series.map(s=>[s.x,s.y,s.mode,s.errorMode,s.error]),[
    [0,3,'line+scatter','symmetric',4],[0,1,'line+scatter','symmetric',2],
  ]);
  assert.equal(config.axes.yScale,'log');
  assert.equal(config.axes.yLogFormat,'decimal');
  assert.equal(config.axes.hideYMinorTicks,true);
  assert.equal(config.axes.xStep,'5');
  assert.throws(()=>restoreSettings(saved,table('列 1','A','SD A','B')),/誤差列/);
});

test('desktop URL-safe legend, duplicate headers, error bounds and auto colors survive import', async () => {
  const label='分析例？ テスト＋', encoded=Buffer.from(label).toString('base64url');
  assert.match(encoded,/[-_]/);
  const saved={plot_type:'General',line_colormap:'viridis',series_items:[
    'x=0: x | y=2: Value | legend_label_b64='+encoded+' | line=auto:5:__AUTO__ | error=minmax:-1:3:4',
    'x=0: x | y=1: Value | line=red:5:#F7574A',
  ]};
  const config=await restoreImportedSettings(saved,table('x','Value','Value.1','lo','hi'),({name,count})=>{
    assert.equal(name,'viridis');assert.equal(count,2);
    return {colors:['#112233','#445566']};
  });
  const [a,b]=config.series;
  assert.deepEqual([a.y,a.name,a.errorMin,a.errorMax,a.color],[2,label,3,4,'#112233']);
  assert.equal(b.color,'#F7574A');
});

test('legacy column maps and single-series defaults work without a series list', () => {
  const meta=table('Time','A','B');
  const mapped=restoreSettings({plot_type:'General',series_map_var:'0:2,0:1'},meta);
  assert.deepEqual(mapped.series.map(s=>s.y),[2,1]);
  const one=restoreSettings({plot_type:'General',x_col:'0: Time',y_col:'2: B',y_offset_default:'1',
    general_options:{marker:'s',linestyle:'--',scatter_enabled:true}},meta).series[0];
  assert.deepEqual([one.y,one.marker,one.lineStyle,one.mode,one.yOffset],[2,'s','--','scatter',1]);
  assert.throws(()=>restoreSettings({plot_type:'General',series_map_var:'0:5'},meta),/見つかりません/);
});

test('one JSON and one data file are paired in either order, without entering the overlay loader', async () => {
  const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  const begin=src.indexOf('async function openDataFiles('), end=src.indexOf('function cancelDataImport(',begin);
  const open=Function('readSettings','openDroppedFile','status',
    'const engineReady=true,loading=false,exporting=false,pendingDataFiles=null;'+src.slice(begin,end)+'return openDataFiles;'
  )((json,parsed,file)=>[json,file],file=>file,()=>{});
  const data=new File([],'example.xlsx'), settings=new File([],'example.JSON');
  assert.deepEqual(await open([settings,data]),[settings,data]);
  assert.deepEqual(await open([data,settings]),[settings,data]);
  assert.equal(await open([settings]),settings);
  assert.equal(await open([settings,settings]),false);
  assert.equal(await open([data,settings,data]),false);
});
