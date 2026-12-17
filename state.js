import {MAX_SHEET_SOURCES} from './sheet-sources.mjs?v=5cfb9085dbdb';
import {validateMatrixOptions} from './matrix-model.mjs?v=d08c8b9af140';
import { resetPresetUnitScales, unitConversion, configureAFMUnits } from "./units.js?v=9127ec4c4f31";
import { validateTableEdits } from './table-edits.mjs?v=27ae7675c457';
export const APP_VERSION = '2.5.30';

// Accept one numeric value or fraction without evaluating JavaScript expressions.
export function parseCoefficient(value) {
  const text = String(value).trim();
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  const parts = text.split('/').map(part => part.trim());
  if (text.length > 100 || parts.length > 2 || parts.some(part => !numeric.test(part) || !Number.isFinite(Number(part)))) return null;
  if (parts.length === 1) return parts[0];
  if (Number(parts[1]) === 0) return null;
  const result = Number(parts[0]) / Number(parts[1]);
  return Number.isFinite(result) ? String(result) : null;
}

// Labels are readable in the picker; values retain the existing unit syntax.
export const UNIT_GROUPS = [
  ['時間', ['s', 'ms', 'μs', 'ns', 'min', 'h']],
  ['長さ', ['pm', 'nm', 'μm', 'mm', 'cm', 'm', 'Å']],
  ['波数・エネルギー', [['cm$^{-1}$', 'cm⁻¹'], 'eV', 'keV', 'MeV']],
  ['電位・電流', ['V', 'mV', 'μV', 'A', 'mA', 'μA', 'nA', 'pA']],
  ['電流密度', [['A/cm$^2$', 'A/cm²'], ['mA/cm$^2$', 'mA/cm²'], ['μA/cm$^2$', 'μA/cm²'], ['nA/cm$^2$', 'nA/cm²']]],
  ['速度', ['nm/min', 'μm/min', 'nm/h', 'μm/h', 'm/s']],
  ['濃度', ['mol/L', 'mmol/L', 'μmol/L', 'mg/L']],
  ['温度・力学', ['°C', 'K', 'N', 'mN', 'μN', 'Pa', 'kPa', 'MPa', 'GPa']],
  ['周波数', ['Hz', 'kHz', 'MHz', 'GHz']],
  ['その他', ['%', 'arb. units', 'cps', '°', 'Ω', 'kΩ', 'S/cm']],
];

// src/plot_settings.py: default_auto_series_colors(), same order and shades.
export const COLORS = ["#1F8FE0", "#D4291E", "#2BA84D", "#D77207", "#7D3EDD", "#787878", "#666666", "#0052A8", "#A10000", "#009F22"];
export const COLOR_PALETTE = {
    blue:["#D8EBFF","#BFE0FF","#A5D5FF","#8BC9FF","#70BEFF","#56B2FF","#3CA6F5","#1F8FE0","#0C74C2","#0052A8"],
    red:["#FFD1CC","#FFB9B1","#FFA198","#FF897F","#FF7166","#F7574A","#E93E31","#D4291E","#BC170C","#A10000"],
    green:["#D8F5DF","#BFEECB","#A6E7B7","#8DDEA2","#74D68D","#5BCC77","#43C262","#2BA84D","#158E38","#009F22"],
    orange:["#FFE3C2","#FFD4A2","#FFC582","#FFB662","#FFA742","#FF9822","#F28610","#D77207","#BC5E03","#A14B00"],
    purple:["#E8D9FF","#DAC3FF","#CCADFF","#BE97FF","#AF81F8","#A06BEB","#9155DD","#7D3EDD","#6725C3","#5A1FA8"],
    gray:["#E0E0E0","#D2D2D2","#C4C4C4","#B6B6B6","#A8A8A8","#9A9A9A","#8A8A8A","#787878","#626262","#4A4A4A"],
    black:["#E6E6E6","#D5D5D5","#C4C4C4","#B3B3B3","#A2A2A2","#8F8F8F","#7C7C7C","#666666","#4A4A4A","#2A2A2A"],
  };

export const PLOT_TYPES = ["CV/LSV", "CA", "CP", "EDX", "XPS Survey", "XPS Core", "XPS Fit", "XAFS", "Raman Spectrum", "AFM Section", "Particle Histogram", "General", "Roughness", "bar_graph_general", "Raman 3D", "Polishing Rate", "Waviness", "Surface Map", "Surface Histogram"];

export function applyPreset(config, preset, metadata) {
  resetPresetUnitScales(config, metadata);
  config.plotType = preset.id;
  const [xLabel, xUnit, yLabel, yUnit] = preset.labels;
  Object.assign(config.axes, {xLabel: xLabel === "auto" ? "" : xLabel, xUnit, yLabel: yLabel === "auto" ? "" : yLabel, yUnit});
  const spectrum = ["EDX", "XPS Survey", "XPS Core", "XPS Fit", "XAFS", "Raman Spectrum"].includes(preset.id);
  Object.assign(config.axes, {hideYTickLabels: spectrum, hideYTicks: spectrum, xScale: "linear", yScale: ['Roughness','Waviness'].includes(preset.id) ? "log" : "linear", grid: preset.id === "Raman 3D"});
  Object.assign(config.axes, {xGrid: false, yGrid: false, xMinorGrid: false, yMinorGrid: false});
  if (['XPS Core','XPS Fit'].includes(preset.id)) {
    // Applying either XPS preset restores the same axis layout, including when
    // switching from a larger map/histogram or a graph with a moved/hidden axis.
    // Project restoration does not apply presets, so saved custom axes survive.
    const defaults = defaultAxes();
    for (const key of ['width','height','hideXLabel','hideYLabel','hideXTickLabels','hideXTicks','hideMinorTicks','hideXMinorTicks','hideYMinorTicks',
      'spineLeft','spineRight','spineTop','spineBottom','yAxisRight','xAxisTop',
      'xLabelX','xLabelY','yLabelX','yLabelY','xLabelPad','yLabelPad','xTickPad','yTickPad']) config.axes[key] = defaults[key];
    Object.assign(config.axes, {hideYTickLabels:true,hideYTicks:true});
  }
  if (['Roughness','Waviness'].includes(preset.id)) config.series.forEach(series => series.mode = "line+scatter");
  if (preset.id === 'Waviness') Object.assign(config.axes, {yMin: '', yMax: '', yStep: '', yMinorStep: '', yLogFormat: 'power', legendPosition: 'best', legendX: '', legendY: ''});
  if (preset.id === "Polishing Rate") {
    Object.assign(config.axes, {width: 5, height: 3.75, xMin: "0", yMin: "0", xMax: "", yMax: "", xStep: "", yStep: "", xMinorStep: "", yMinorStep: "", hideXTicks: false, hideXTickLabels: false, hideMinorTicks: false, hideXMinorTicks: false, hideYMinorTicks: false, hideY2MinorTicks: false, legend: true, legendPosition: "upper left", legendX: "", legendY: ""});
    config.series.forEach((series, index) => Object.assign(series, {mode: "line+scatter", marker: "o", lineStyle: "-", color: index === 2 ? "#000000" : COLORS[index % COLORS.length]}));
  }
  config.options ||= {};
  if(preset.id==='AFM Section')configureAFMUnits(config,metadata);
  else delete config.options.afmSourceUnits;
}

export function zoomAt(view, factor, point) {
  const zoom = Math.max(.25, Math.min(4, view.zoom * factor));
  const ratio = zoom / view.zoom;
  return {zoom, x: point.x - (point.x - view.x) * ratio, y: point.y - (point.y - view.y) * ratio};
}

export function shiftCoordinate(value, delta, range, scale, coordinateSystem) {
  if (coordinateSystem === "axes_fraction") return Number(value) + delta;
  const [low, high] = range;
  return scale === "log" ? Number(value) * Math.exp(delta * (Math.log(high) - Math.log(low))) : Number(value) + delta * (high - low);
}

export function snapPoint(anchor, point) {
  const dx=point.x-anchor.x,dy=point.y-anchor.y,length=Math.hypot(dx,dy);
  const angle=Math.round(Math.atan2(dy,dx)*180/Math.PI/15)*15*Math.PI/180;
  return {x:anchor.x+length*Math.cos(angle),y:anchor.y+length*Math.sin(angle)};
}

export function defaultAxes() {
  return {
    xLabelX: "", xLabelY: "", yLabelX: "", yLabelY: "", y2LabelX: "", y2LabelY: "",
    xLabel: "", yLabel: "", xUnit: "auto", yUnit: "auto", xScale: "linear", yScale: "linear",
    xMin: "", xMax: "", yMin: "", yMax: "", xStep: "", yStep: "", width: 4, height: 3,
    xFitData: true, yFitData: true, y2FitData: true,
    xMinorStep: "", yMinorStep: "",
    yColor: "auto", y2Color: "auto", y2Label: "", y2Unit: "auto", y2Scale: "linear",
    y2Min: "", y2Max: "", y2Step: "", y2MinorStep: "", y2LogFormat: "power", y2LabelPad: 2, y2TickPad: 0,
    hideY2Label: false, hideY2TickLabels: false, hideY2Ticks: false,
    fontFamily: "Arial", japaneseFontFamily: "Noto Sans JP", fontScale: 1, tickFontScale: 1, labelFontScale: 1,
    xUnitScale: 1, yUnitScale: 1, y2UnitScale: 1,
    spineScale: 1, dataLineScale: 1, tickLength: 1, xLabelPad: 2, yLabelPad: 2, xTickPad: 0, yTickPad: 0,
    ...Object.fromEntries(['x','y','y2'].flatMap(axis=>['MajorTickWidth','MinorTickWidth','MajorTickLength','MinorTickLength'].map(key=>[axis+key,1]))),
    xLogFormat: "power", yLogFormat: "power", hideXLabel: false, hideYLabel: false,
    hideXTickLabels: false, hideYTickLabels: false, hideXTicks: false, hideYTicks: false,
    hideMinorTicks: false, hideXMinorTicks: false, hideYMinorTicks: false, hideY2MinorTicks: false,
    spineLeft: true, spineRight: true, spineTop: true, spineBottom: true,
    yAxisRight: false, xAxisTop: false, spineColor: "#000000",
    legend: true, legendPosition: "best", legendX: "", legendY: "", legendZOrder:5, legendScale: 1, legendFontScale: 1, legendStyle: "symbols", legendMode: "together", legendTextColorMode:'auto',legendTextColor:'#000000',
    transparent: true, backgroundColor: "#ffffff", backgroundAlpha: 1, grid: false,
    xGrid: false, yGrid: false, xMinorGrid: false, yMinorGrid: false,
    gridStyle: "-", gridWidth: .5, gridColor: "#808080", gridAlpha: .2,
    minorGridStyle: "-", minorGridWidth: .4, minorGridColor: "#808080", minorGridAlpha: .12,
    plotBackgroundEnabled: false, plotBackgroundColor: "#ffffff", plotBackgroundAlpha: 1,
    markerEdgeWidth: 0.6, errorLineWidth: 0.8, errorCapSize: 3, errorCapThick: 0.8,
  };
}

export function createSeries(x, y, name, index = 0, plotType = "General") {
  return { x, y, name, yAxis: "left", visible: true, legendVisible:true, legendX:'', legendY:'', legendZOrder:5, legendStyle:'auto',legendFontSize:'',legendTextColorMode:'inherit',legendTextColor:'#000000', color: plotType === "Polishing Rate" && index === 2 ? "#000000" : COLORS[index % COLORS.length], scatterColor: "auto", mode: ['Polishing Rate','Waviness'].includes(plotType) ? "line+scatter" : "line", lineWidth: 1, lineStyle: "-", lineInterpolation: "linear", lineAlpha: 1, marker: "o", markerSize: 18, markerEdgeColor: "auto", markerFaceColor: "auto", markerEdgeAlpha: 0.8, markerFaceAlpha: 0.8, xOffset: 0, yOffset: 0, error: "", errorMode: "auto", errorMin: "", errorMax: "", errorPlus: "", errorMinus: "", trendType: "none", trendOrigin: false, trendDegree: 2, trendEquation: true, trendColor: "auto", trendStyle: "--", trendWidth: 1, trendFontSize: 6, trendDigits: 4, trendX: "", trendY: "", xFactor:1, yFactor:1, detrend:false, detrendMin:'', detrendMax:'', detrendSlope:'', density:false, currentUnit:'A', area:1, areaUnit:'cm2', normalization:'none', referenceMode:'max', referencePoint:1, referenceMin:'', referenceMax:'', referenceValue:1 };
}

export function initialSeries(columns, plotType = 'General') {
  // Repeated X headers identify the existing electrochemistry XY-pair layout.
  // Other multi-column tables use one X followed by all numeric Y columns.
  const xName = name => String(name).trim().toLowerCase().replace(/(?:\s*\[\d+\]|\.\d+)$/, '').replace(/\d+/g, '');
  if (['CV/LSV','CA','CP'].includes(plotType) && columns.length >= 4 && columns.length % 2 === 0 &&
      xName(columns[0].name) && columns.every((column, index) => column.numeric > 0 && (index % 2 === 1 || xName(column.name) === xName(columns[0].name)))) {
    return columns.filter((_, index) => index % 2 === 1).slice(0, 32)
      .map((column, index) => createSeries(columns[index * 2].index, column.index, column.name, index));
  }
  const numeric = columns.filter(column => column.numeric > 0);
  const x = plotType === 'bar_graph_general' ? 0 : numeric[0]?.index;
  if (x === undefined) return [];
  return numeric.filter(column => column.index !== x).slice(0, 32)
    .map((column, index) => createSeries(x, column.index, column.name, index, plotType));
}

export function initialCombinedSeries(group) {
  const type = ['XPS Fit','Particle Histogram','bar_graph_general','Raman 3D','Surface Map','Surface Histogram'].includes(group.plotType) ? 'General' : group.plotType;
  return initialSeries(group.columns.map(column => ({...column, name:column.originalName})), type);
}

export function safeStem(name) {
  return String(name || "graph").replace(/(?:\.plot)?\.(xlsx|xlsm|xls|csv|txt|svg|png|pdf|pptx|json)$/i, "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 120).replace(/[. ]+$/, "") || "graph";
}

export function makeSettings(config, metadata, headerRow) {
  const options = structuredClone(config.options || {});
  if (options.diameterColumn !== undefined) options.diameterColumnName = metadata.columns[Number(options.diameterColumn)]?.name;
  for (const fill of options.fills || []) for (const key of ["x", "upper", "lower"]) fill[`${key}Name`] = metadata.columns[Number(fill[key])]?.name;
  return {
    format: "plotlauncher-web", version: 1, rangeDefaultsVersion: 1,
    data: { filename: metadata.filename, sheet: metadata.sheets[metadata.sheetIndex], headerRow },
    plotType: config.plotType || "General", options,
    axes: structuredClone(config.axes), annotations: structuredClone(config.annotations || []),
    series: config.series.map(series => ({ ...series, xColumn: metadata.columns[Number(series.x)]?.name, yColumn: metadata.columns[Number(series.y)]?.name, ...Object.fromEntries(["error", "errorMin", "errorMax", "errorPlus", "errorMinus"].map(key => [`${key}Column`, series[key] === "" || series[key] == null ? "" : metadata.columns[Number(series[key])]?.name])) })),
  };
}

const MB = 1024 * 1024;
export const PROJECT_MAX_SIZE = 130 * MB;

function projectBytes(value, limit) {
  if (typeof value !== 'string' || !value.length || value.length > Math.ceil(limit / 3) * 4 || value.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error('プロジェクトのデータが壊れています。');
  const binary = atob(value);
  if (binary.length > limit) throw new Error('プロジェクトのデータが大きすぎます。');
  return Uint8Array.from(binary, char => char.charCodeAt(0)).buffer;
}

function projectBase64(bytes) {
  const array = new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < array.length; i += 32768) binary += String.fromCharCode(...array.subarray(i, i + 32768));
  return btoa(binary);
}

function encodeProjectFiles(files) {
  const firstByBytes = new Map();
  return files.map(({filename,bytes,sheetIndex,headerRow},index) => {
    const first = firstByBytes.get(bytes);
    if (first !== undefined && files[first].filename === filename) return {filename,sheetIndex,headerRow,sameFileAs:first};
    firstByBytes.set(bytes,index);
    return {filename,sheetIndex,headerRow,base64:projectBase64(bytes)};
  });
}

export function makeProject(settings, data, fonts = [], workspace = {}) {
  const saved = {format:'plotlauncher-project', version:1, settings:structuredClone(settings),
    data:{filename:data.filename, base64:data.files?'':projectBase64(data.bytes), ...(data.files?{files:encodeProjectFiles(data.files)}:{}), ...(data.tableEdits?.length?{tableEdits:structuredClone(validateTableEdits(data.tableEdits))}:{}), ...(data.selectedSheets?{selectedSheets:[...data.selectedSheets]}:{}), sheetIndex:data.sheetIndex, headerRow:data.headerRow, sample:!!data.sample},
    fonts:fonts.map(font => ({name:font.name, family:font.family, base64:projectBase64(font.bytes)})), workspace:structuredClone(workspace)};
  parseProject(saved);
  return saved;
}

export function parseProject(saved) {
  if (saved?.format !== 'plotlauncher-project' || saved.version !== 1) throw new Error('PlotLauncher Webのプロジェクトファイルを選んでください。');
  const data = saved.data, settings = saved.settings, workspace = saved.workspace || {};
  if(workspace.sourceFileLink!=null&&(!workspace.sourceFileLink||typeof workspace.sourceFileLink!=='object'||!(/^[a-f\d]{64}$/).test(workspace.sourceFileLink.fingerprint)||workspace.sourceFileLink.token&&!(/^[a-f\d-]{36}$/).test(workspace.sourceFileLink.token)))throw Error('元ファイルの対応情報を確認してください。');
  validateTableEdits(data?.tableEdits);
  if(workspace.figureStudioContent!==undefined&&!['figure','colorbar'].includes(workspace.figureStudioContent))throw Error('Studioへの出力設定を確認してください。');
  if(workspace.projectFileName!==undefined&&(typeof workspace.projectFileName!=='string'||!workspace.projectFileName||workspace.projectFileName.length>255||/[\\/\u0000-\u001f]/.test(workspace.projectFileName)))throw Error('プロジェクトのファイル名を確認してください。');
  if(workspace.figureStudioLegacyProjectId!==undefined&&(typeof workspace.figureStudioLegacyProjectId!=='string'||!/^[a-zA-Z0-9-]{16,100}$/.test(workspace.figureStudioLegacyProjectId)))throw Error('元プロジェクトの識別情報を確認してください。');
  if(workspace.figureStudioProjectId!==undefined&&!/^[a-zA-Z0-9-]{16,100}$/.test(workspace.figureStudioProjectId))throw Error('プロジェクトの識別情報を確認してください。');
  if (!data || typeof data.filename !== 'string' || data.filename.length > 255 || !/\.(xlsx|xlsm|xls|csv|txt)$/i.test(data.filename) || !Number.isInteger(data.sheetIndex) || data.sheetIndex < 0 || data.sheetIndex > 1000 || !Number.isInteger(data.headerRow) || data.headerRow < 1 || data.headerRow > 1000 || typeof data.sample !== 'boolean') throw new Error('プロジェクトのデータ・シート・ヘッダー行を確認してください。');
  if(data.selectedSheets!==undefined&&(!Array.isArray(data.selectedSheets)||!data.selectedSheets.length||data.selectedSheets.length>1001||new Set(data.selectedSheets).size!==data.selectedSheets.length||data.selectedSheets.some(index=>!Number.isInteger(index)||index<0||index>1000)||!data.selectedSheets.includes(data.sheetIndex)))throw new Error('プロジェクトの選択シートを確認してください。');
  if (settings?.format !== 'plotlauncher-web' || settings.version !== 1 || settings.data?.filename !== data.filename || settings.data?.headerRow !== data.headerRow || !Array.isArray(settings.series) || !settings.series.length || !settings.axes) throw new Error('プロジェクトのグラフ設定を確認してください。');
  if (!Array.isArray(saved.fonts) || saved.fonts.length > 32) throw new Error('プロジェクトのフォントを確認してください。');
  let total = 0;
  const fonts = saved.fonts.map(font => {
    if (typeof font?.name !== 'string' || font.name.length > 255 || typeof font.family !== 'string' || !font.family || font.family.length > 200) throw new Error('プロジェクトのフォントを確認してください。');
    const bytes = projectBytes(font.base64, 20 * MB); total += bytes.byteLength;
    if (total > 60 * MB) throw new Error('プロジェクトのフォントは合計60 MB以内にしてください。');
    return {name:font.name, family:font.family, bytes};
  });
  if (typeof workspace.saveName !== 'string' || workspace.saveName.length > 120 || ![150,300,600,1200].includes(workspace.pngDpi) || !workspace.view || !Number.isFinite(workspace.view.zoom) || workspace.view.zoom < .25 || workspace.view.zoom > 4 || !Number.isFinite(workspace.view.x) || !Number.isFinite(workspace.view.y) || !Array.isArray(workspace.sections) || workspace.sections.length > 20 || workspace.sections.some(open => typeof open !== 'boolean')) throw new Error('プロジェクトの画面・保存設定を確認してください。');
  if (workspace.sheetMode !== undefined && !['shared','individual'].includes(workspace.sheetMode)) throw new Error('プロジェクトの一括／個別設定を確認してください。');
  const shared = workspace.sharedSettings;
  if (shared != null && (shared.format !== 'plotlauncher-web' || shared.version !== 1 || shared.data?.filename !== data.filename || typeof shared.data.sheet !== 'string' || !Number.isInteger(shared.data.headerRow) || shared.data.headerRow < 1 || shared.data.headerRow > 1000 || !Array.isArray(shared.series) || shared.series.length < 1 || shared.series.length > 32 || !shared.axes || typeof shared.axes !== 'object')) throw new Error('プロジェクトの共通設定を確認してください。');
  if (workspace.sheetSettings !== undefined) {
    const indexes = new Set();
    if (!Array.isArray(workspace.sheetSettings) || workspace.sheetSettings.length > 1001) throw new Error('プロジェクトのシート設定を確認してください。');
    for (const item of workspace.sheetSettings) {
      const setting = item?.settings;
      if (!Number.isInteger(item?.sheetIndex) || item.sheetIndex < 0 || item.sheetIndex > 1000 || indexes.has(item.sheetIndex) || setting?.format !== 'plotlauncher-web' || setting.version !== 1 || setting.data?.filename !== data.filename || typeof setting.data.sheet !== 'string' || !Number.isInteger(setting.data.headerRow) || setting.data.headerRow < 1 || setting.data.headerRow > 1000 || !Array.isArray(setting.series) || setting.series.length < 1 || setting.series.length > 32 || !setting.axes || typeof setting.axes !== 'object') throw new Error('プロジェクトのシート設定を確認してください。');
      indexes.add(item.sheetIndex);
      if (setting.inheritFirstSheet !== undefined && (typeof setting.inheritFirstSheet !== 'boolean' || setting.inheritFirstSheet && item.sheetIndex === 0)) throw new Error('プロジェクトのシート設定を確認してください。');
      if (setting.inheritSharedSettings !== undefined && (typeof setting.inheritSharedSettings !== 'boolean' || setting.inheritSharedSettings && !shared)) throw new Error('プロジェクトの共通設定を確認してください。');
    }
    if (workspace.sheetSettings.some(item=>item.settings.inheritFirstSheet) && !indexes.has(0)) throw new Error('プロジェクトの先頭シート設定を確認してください。');
  }
  let files;
  if(data.files!==undefined){
    if(!Array.isArray(data.files)||!data.files.length||data.files.length>MAX_SHEET_SOURCES)throw new Error('プロジェクトの複数ファイルを確認してください。');
    let size=0;
    files=[];
    for(const file of data.files){
      if(typeof file?.filename!=='string'||file.filename.length>255||!/\.(xlsx|xlsm|xls|csv|txt)$/i.test(file.filename)||!Number.isInteger(file.sheetIndex)||file.sheetIndex<0||file.sheetIndex>1000||!Number.isInteger(file.headerRow)||file.headerRow<1||file.headerRow>1000)throw new Error('プロジェクトの元ファイル・シート・ヘッダー行を確認してください。');
      let bytes;
      if(file.sameFileAs!==undefined){
        const original=Number.isInteger(file.sameFileAs)&&files[file.sameFileAs];
        if(!original||original.filename!==file.filename||file.base64!==undefined)throw new Error('プロジェクトの元ファイルの参照が不正です。');
        bytes=original.bytes;
      }else{
        bytes=projectBytes(file.base64,30*MB);size+=bytes.byteLength;
        if(size>30*MB)throw new Error('元データは合計30 MB以内にしてください。');
      }
      files.push({filename:file.filename,sheetIndex:file.sheetIndex,headerRow:file.headerRow,bytes});
    }
  }
  return {settings:structuredClone(settings), data:{...data,...(files?{files}:{bytes:projectBytes(data.base64,30 * MB)})}, fonts, workspace:structuredClone(workspace)};
}

export function restoreSettings(document, metadata) {
  if (document?.plot_type && !document.format) return restoreSettings(fromDesktopSettings(document, metadata), metadata);
  if (document?.format !== "plotlauncher-web" || document.version !== 1 || !Array.isArray(document.series) || document.series.length < 1 || document.series.length > 32 || !document.axes || typeof document.axes !== "object") {
    throw new Error("PlotLauncherのデスクトップ版またはWeb版で保存した設定JSONを選んでください。");
  }
  const find = name => {
    const index = metadata.columns.findIndex(column => column.name === name);
    if (index < 0) throw new Error(`列「${name}」が見つかりません。同じ列名のデータを読み込んでください。`);
    return index;
  };
  const axes = defaultAxes();
  for (const axis of ["x", "y"]) {
    if (!Object.hasOwn(document.axes, `${axis}Unit`) && document.axes[`${axis}Label`]) axes[`${axis}Unit`] = "";
  }
  for (const key of Object.keys(axes)) {
    if (Object.hasOwn(document.axes, key)) {
      const value = document.axes[key];
      const expected = typeof axes[key];
      // Dragging and older desktop projects can store numeric coordinates.
      // Keep the blank-or-string representation used by the input controls.
      if (typeof value === 'number' && Number.isFinite(value) && /^(?:legend[XY]|(?:x|y|y2)(?:Min|Max|Step|MinorStep|Label[XY]))$/.test(key)) {
        axes[key] = String(value); continue;
      }
      if (expected === "boolean" ? typeof value !== "boolean" : expected === "string" ? typeof value !== "string" : !["number", "string"].includes(typeof value)) throw new Error("設定JSONの軸設定を確認してください。");
      axes[key] = value;
    }
  }
  if(!['symbols','text'].includes(axes.legendStyle) || !['together','individual'].includes(axes.legendMode))throw new Error('凡例の表示方法を確認してください。');
  if(!Number.isFinite(Number(axes.legendZOrder)) || Math.abs(Number(axes.legendZOrder))>1000000)throw Error('凡例の重なり順を確認してください。');
  const validLegendColor=(mode,color,individual=false)=>[...(individual?['inherit']:[]),'auto','black','series','custom'].includes(mode) && typeof color==='string' && /^#[\da-f]{6}$/i.test(color);
  if(!validLegendColor(axes.legendTextColorMode,axes.legendTextColor))throw new Error('凡例の文字色を確認してください。');
  for(const prefix of ['grid','minorGrid']){
    if(!['-','--','-.',':'].includes(axes[prefix+'Style']) || !/^#[\da-f]{6}$/i.test(axes[prefix+'Color']))throw new Error('グリッド線の線種・色を確認してください。');
    for(const [suffix,max] of [['Width',5],['Alpha',1]]){
      const value=axes[prefix+suffix];
      if(String(value).trim()==='' || !Number.isFinite(Number(value)) || Number(value)<0 || Number(value)>max)throw new Error('グリッド線の太さ・不透明度を確認してください。');
    }
  }
  // Earlier automatic ranges saved the then-default false flag. Upgrade only
  // automatic endpoints; numeric limits remain authoritative in the renderer.
  if(document.rangeDefaultsVersion===undefined)for(const axis of ['x','y','y2']){
    if(axes[axis+'Min']==='' || axes[axis+'Max']==='')axes[axis+'FitData']=true;
  }
  for (const key of ['hideXMinorTicks','hideYMinorTicks','hideY2MinorTicks']) {
    if (!Object.hasOwn(document.axes, key)) axes[key] = axes.hideMinorTicks;
  }
  // Older projects had one switch for both directions, at major ticks only.
  for (const key of ['xGrid','yGrid']) if (!Object.hasOwn(document.axes, key)) axes[key] = axes.grid;
  const series = document.series.map((item, index) => {
    if (!item || typeof item !== "object" || typeof item.xColumn !== "string" || typeof item.yColumn !== "string") throw new Error("設定JSONの系列設定を確認してください。");
    const result = createSeries(find(item.xColumn), find(item.yColumn), item.yColumn, index);
    for (const key of Object.keys(result)) {
      if (["x", "y", "error", "errorMin", "errorMax", "errorPlus", "errorMinus"].includes(key)) continue;
      if (Object.hasOwn(item, key)) {
        if (['visible','legendVisible','trendOrigin','trendEquation','detrend','density'].includes(key)) {
          if (typeof item[key] !== 'boolean') throw new Error("設定JSONの系列表示を確認してください。");
          result[key] = item[key]; continue;
        }
        if (key === 'lineInterpolation' && !['linear','smooth'].includes(item[key])) throw new Error('線の結び方を確認してください。');
        if (key === 'yAxis' && !['left','right'].includes(item[key])) throw new Error("設定JSONのY軸を確認してください。");
        if (key === 'trendType' && !['none','linear','polynomial','exponential','logarithmic','power'].includes(item[key])) throw new Error("設定JSONの近似線を確認してください。");
        if (key === 'normalization' && !['none','ratio','relative'].includes(item[key]) || key === 'referenceMode' && !['max','peakHeight','maxRange','peakHeightRange','manual','first','point','range'].includes(item[key]) || key === 'currentUnit' && !['A','mA','μA','nA','pA'].includes(item[key]) || key === 'areaUnit' && !['cm2','mm2','m2'].includes(item[key])) throw new Error('設定JSONのデータ補正を確認してください。');
        if (!["string", "number"].includes(typeof item[key])) throw new Error("設定JSONの系列設定を確認してください。");
        result[key] = item[key];
      }
    }
    if (item.errorColumn !== undefined && typeof item.errorColumn !== "string") throw new Error("設定JSONの誤差列を確認してください。");
    result.error = item.errorColumn ? find(item.errorColumn) : "";
    for (const key of ["errorMin", "errorMax", "errorPlus", "errorMinus"]) {
      if (item[`${key}Column`] !== undefined && typeof item[`${key}Column`] !== "string") throw new Error("設定JSONの誤差列を確認してください。");
      result[key] = item[`${key}Column`] ? find(item[`${key}Column`]) : "";
    }
    if((result.legendX==='')!==(result.legendY==='') || [result.legendX,result.legendY].some(value=>value!=='' && (!Number.isFinite(Number(value)) || Math.abs(Number(value))>10)))throw new Error('系列ごとの凡例位置を確認してください。');
    if(!['auto','symbols','text'].includes(result.legendStyle) || result.legendFontSize!=='' && (!Number.isFinite(Number(result.legendFontSize)) || Number(result.legendFontSize)<2 || Number(result.legendFontSize)>72))throw new Error('系列ごとの凡例表示を確認してください。');
    if(!validLegendColor(result.legendTextColorMode,result.legendTextColor,true))throw new Error('系列ごとの凡例文字色を確認してください。');
    if(!Number.isFinite(Number(result.legendZOrder)) || Math.abs(Number(result.legendZOrder))>1000000)throw Error('系列ごとの凡例の重なり順を確認してください。');
    return result;
  });
  const plotType = document.plotType || "General";
  if (!PLOT_TYPES.includes(plotType)) throw new Error("設定JSONのプロット種別を確認してください。");
  if(plotType==='Surface Map')for(const axis of ['x','y'])if(axes[axis+'Label']===axis.toUpperCase()+' Position')axes[axis+'Label']=axis.toUpperCase()+' position';
  if(plotType==='Surface Histogram'&&axes.y2Label==='Cumulative undersize')axes.y2Label='Cumulative frequency';
  const restored = { axes, series, plotType, options: structuredClone(document.options || {}) };
  if(restored.options.matrix!==undefined)restored.options.matrix=validateMatrixOptions(restored.options.matrix);
  if(restored.options.colormapRange!==undefined){
    const range=restored.options.colormapRange;
    if(!range || Array.isArray(range) || typeof range!=='object' || !['viridis','plasma','spectrum'].includes(range.name) || !['both','line','scatter'].includes(range.target) || [range.start,range.end].some(value=>typeof value!=='number' || !Number.isFinite(value) || value<0 || value>1) || range.start>range.end)throw new Error('配色の範囲を確認してください。');
  }
  if(restored.options.legendEntries!==undefined){
    const entries=restored.options.legendEntries;
    if(!entries || Array.isArray(entries) || typeof entries!=='object' || Object.keys(entries).length>200)throw new Error('凡例項目の設定を確認してください。');
    for(const [key,item] of Object.entries(entries)){
      if(key.length>200 || !item || Array.isArray(item) || typeof item!=='object' || Object.keys(item).some(key=>!['x','y','visible','style','fontSize','textColorMode','textColor','zorder'].includes(key)) || item.visible!==undefined && typeof item.visible!=='boolean' || item.style!==undefined && !['auto','symbols','text'].includes(item.style) || item.fontSize!==undefined && item.fontSize!=='' && (!['string','number'].includes(typeof item.fontSize) || !Number.isFinite(Number(item.fontSize)) || Number(item.fontSize)<2 || Number(item.fontSize)>72) || !validLegendColor(item.textColorMode ?? 'inherit',item.textColor ?? '#000000',true))throw new Error('凡例項目の設定を確認してください。');
      const coords=[item.x ?? '',item.y ?? ''];if((coords[0]==='')!==(coords[1]==='') || coords.some(value=>value!=='' && (!['string','number'].includes(typeof value) || !Number.isFinite(Number(value)) || Math.abs(Number(value))>10)))throw new Error('凡例項目の位置を確認してください。');
      if(item.zorder!==undefined && (!['string','number'].includes(typeof item.zorder) || !Number.isFinite(Number(item.zorder)) || Math.abs(Number(item.zorder))>1000000))throw Error('凡例項目の重なり順を確認してください。');
    }
  }
  if(restored.options.processingAxes!==undefined){
    const snapshots=restored.options.processingAxes;
    if(!snapshots || Array.isArray(snapshots) || typeof snapshots!=='object' || Object.keys(snapshots).some(key=>!['y','y2'].includes(key)))throw new Error('補正前の軸設定を確認してください。');
    for(const [axis,snapshot] of Object.entries(snapshots)){
      const allowed=['Label','Unit','UnitScale','Min','Max','Step','MinorStep'].map(suffix=>axis+suffix);
      if(!snapshot || !['density','normalized'].includes(snapshot.kind) || !snapshot.original || Object.keys(snapshot.original).some(key=>!allowed.includes(key) || !['string','number'].includes(typeof snapshot.original[key])) || !Number.isFinite(Number(snapshot.original[axis+'UnitScale'])) || Number(snapshot.original[axis+'UnitScale'])<=0)throw new Error('補正前の軸設定を確認してください。');
    }
  }
  const optionColumn = key => { if (restored.options[`${key}Name`]) restored.options[key] = find(restored.options[`${key}Name`]); };
  optionColumn("diameterColumn");
  for (const fill of restored.options.fills || []) for (const key of ["x", "upper", "lower"]) if (fill[`${key}Name`]) fill[key] = find(fill[`${key}Name`]);
  if (document.annotations?.length) {
    if (!Array.isArray(document.annotations) || document.annotations.length > 200) throw new Error("設定JSONの注釈を確認してください。");
    restored.annotations = structuredClone(document.annotations);
  }
  // Preserve older density projects as the equivalent, visible Y multiplier.
  for (const item of series) if (item.density) {
    const axis=item.yAxis==='right'?'y2':'y', normalized=item.normalization!=='none';
    const area=Number(item.area)*({cm2:1,mm2:.01,m2:1e4})[item.areaUnit];
    let factor=Number(item.yFactor)*unitConversion(item.currentUnit,'A')/area;
    if(!normalized) {
      const unit=axes[axis+'Unit']==='auto'?'mA/cm$^2$':axes[axis+'Unit'];
      const display=unitConversion('A/cm$^2$',unit);
      if(!display)throw new Error('保存済みの電流密度の単位を確認してください。');
      factor*=display/Number(axes[axis+'UnitScale']);axes[axis+'Unit']=unit;
    }
    if(!(area>0)||!Number.isFinite(factor))throw new Error('保存済みの係数・面積を確認してください。');
    item.yFactor=Number(factor.toPrecision(15));item.density=false;
    if(!axes[axis+'Label'])axes[axis+'Label']=normalized?'Normalized value':'Current density';
  }
  for(const [axis,snapshot] of Object.entries(restored.options.processingAxes || {}))if(snapshot.kind==='density')delete restored.options.processingAxes[axis];
  return restored;
}

// A settings document can hint at a data file, but never grants access to a path.
export function settingsDataSource(saved) {
  const desktop = !!saved?.plot_type && !saved.format;
  if (desktop) {
    if (!PLOT_TYPES.includes(saved.plot_type)) throw new Error(`「${saved.plot_type}」の描画形式は未対応です。`);
    if (saved.series_items != null && !Array.isArray(saved.series_items)) throw new Error("設定の系列を確認してください。");
    if (saved.annotations != null && (!Array.isArray(saved.annotations) ||
        saved.annotations.some(item => !['text','segment','arrow'].includes(item?.type)))) {
      throw new Error("設定JSONの注釈を確認してください。");
    }
  } else if (saved?.format !== "plotlauncher-web" || saved.version !== 1 || !saved.axes || !saved.series?.length) {
    throw new Error("PlotLauncherのデスクトップ版またはWeb版で保存した設定JSONを選んでください。");
  }
  const path = desktop ? saved.xlsx_path : saved.data?.filename;
  const filename = typeof path === 'string' ? path.trim().split(/[\\/]/).pop() : '';
  const sheetIndex = desktop ? Number(saved.sheet_index ?? 0) : 0;
  const headerRow = Number((desktop ? saved.header_row : saved.data?.headerRow) ?? 1);
  if (!Number.isInteger(sheetIndex) || sheetIndex < 0 || sheetIndex > 1000 ||
      !Number.isInteger(headerRow) || headerRow < 1 || headerRow > 1000) {
    throw new Error("設定JSONのシート番号・ヘッダー行を確認してください。");
  }
  return {desktop, filename, sheetIndex, headerRow, sheet:desktop ? '' : saved.data?.sheet || ''};
}

// Both applying settings in place and staging a new workbook use the same
// conversion, including palettes computed by the plotting engine.
export async function restoreImportedSettings(saved, metadata, getColors) {
  const config = restoreSettings(saved, metadata);
  if (saved.plot_type && !saved.format) {
    for (const [source, field, token] of [['line_colormap','color','line'],['scatter_colormap','scatterColor','scatter']]) {
      const name = saved[source];
      if (!['viridis','virigit','plasma','spectrum'].includes(name)) continue;
      const {colors} = await getColors({name, count:config.series.length});
      config.series.forEach((item, i) => {
        const text = saved.series_items?.[i] || '';
        if (!text.includes(token+'=') || text.includes(token+'=auto:')) item[field] = colors[i];
      });
    }
  }
  return config;
}

// Read the actual v4.1 desktop snapshot structure. Unsupported plot types are
// rejected so a different scientific plot is never silently drawn as General.
function fromDesktopSettings(saved, metadata) {
  if (!PLOT_TYPES.includes(saved.plot_type)) throw new Error(`「${saved.plot_type}」の描画形式は未対応です。`);
  const axes = defaultAxes(), general = saved.general_options || {}, styles = saved.style_scales || {}, axisOptions = saved.axis_options || {};
  axes.fontFamily = "Arial";
  axes.width = saved.axes_size_cm?.w ?? 4; axes.height = saved.axes_size_cm?.h ?? 3;
  axes.spineScale = styles.line_width ?? 1; axes.tickFontScale = styles.tick_font ?? 1;
  axes.labelFontScale = styles.label_font ?? 1; axes.tickLength = styles.tick_length ?? 1;
  axes.legend = saved.preview_legend ?? true;
  axes.legendX = saved.legend_position?.x ?? ""; axes.legendY = saved.legend_position?.y ?? "";
  axes.legendScale = saved.legend_scale?.size ?? 1; axes.legendFontScale = saved.legend_scale?.font ?? 1;
  axes.spineColor = saved.spine_color === "black" ? "#000000" : saved.spine_color || "#000000";
  for (const axis of ["x", "y"]) {
    axes[`${axis}Scale`] = axisOptions[`${axis}scale`] || "linear";
    axes[`${axis}LogFormat`] = axisOptions[`${axis}log_format`] || "power";
    axes[`${axis}Min`] = saved.range_auto?.[axis] ? "" : String(saved[`${axis}_range`]?.min ?? "");
    axes[`${axis}Max`] = saved.range_auto?.[axis] ? "" : String(saved[`${axis}_range`]?.max ?? "");
    axes[`${axis}Step`] = saved.tick_auto?.[axis] ? "" : String(saved.tick_step?.[axis] ?? "");
    axes[`${axis}Label`] = saved.axis_labels?.[`${axis}_text`] === "auto" ? "" : saved.axis_labels?.[`${axis}_text`] || "";
    axes[`${axis}Unit`] = saved.axis_labels?.[`${axis}_unit`] ?? "auto";
    axes[`${axis}LabelPad`] = saved.axis_padding?.[`${axis}_label`] || 0;
    axes[`${axis}TickPad`] = saved.axis_padding?.[`${axis}_tick`] || 0;
  }
  for (const [key, source] of Object.entries({hideXLabel:"hide_xlabel",hideYLabel:"hide_ylabel",hideXTickLabels:"hide_xticklabels",hideYTickLabels:"hide_yticklabels",hideXTicks:"hide_xticks",hideYTicks:"hide_yticks",hideMinorTicks:"hide_minorticks",yAxisRight:"yaxis_right",xAxisTop:"xaxis_top"})) axes[key] = axisOptions[source] ?? false;
  for (const key of ['hideXMinorTicks','hideYMinorTicks','hideY2MinorTicks']) axes[key] = axes.hideMinorTicks;
  for (const side of ["Left", "Right", "Top", "Bottom"]) axes[`spine${side}`] = !axisOptions[`hide_spine_${side.toLowerCase()}`];
  axes.markerEdgeWidth = general.scatter_edge_width ?? .6;
  axes.errorLineWidth = general.error_linewidth ?? .8; axes.errorCapSize = general.error_capsize ?? 3; axes.errorCapThick = general.error_capthick ?? .8;

  const color = (base, shade, fallback = "auto") => base === "custom" && /^#[0-9a-f]{6}$/i.test(shade) ? shade : base === "white" ? "#ffffff" : COLOR_PALETTE[base]?.[Number(shade)] || (/^#[0-9a-f]{6}$/i.test(base) ? base : base === "none" ? "none" : fallback);
  if (saved.figure_background) {
    axes.backgroundColor = color(saved.figure_background.base, saved.figure_background.shade, "#ffffff");
    axes.backgroundAlpha = saved.figure_background.alpha ?? 0;
    axes.transparent = Number(axes.backgroundAlpha) === 0;
  }
  const find = (index, name) => {
    const column = metadata.columns[index];
    // Excel's blank headings are "None" in xlwings and "列 N" in the Web app.
    // A repeated heading may acquire a suffix, e.g. Sample.1 or Sample [2].
    if (column && (!name || name === 'None' || /^Unnamed:/.test(name) ||
        column.name.replace(/(?:\.\d+| \[\d+\])$/, '') === name)) return index;
    const ci = metadata.columns.findIndex(item => item.name === name);
    if (ci >= 0) return ci;
    if (column) return index;
    throw new Error(`設定の列「${name || index + 1}」が見つかりません。シート・ヘッダー行を確認してください。`);
  };
  const fieldsOf = item => Object.fromEntries(item.split('|').map(part => {
    const at = part.indexOf('=');
    return [part.slice(0, at).trim(), part.slice(at + 1).trim()];
  }));
  const columnOf = field => {
    const match = /^(\d+)(?:\s*:\s*(.*))?$/.exec(field ?? '');
    if (!match) throw new Error("設定の列指定を確認してください。");
    return find(Number(match[1]), match[2]);
  };
  const errorColumn = value => {
    if (value === undefined || value === '-1' || value === '') return '';
    if (!/^\d+$/.test(value) || !metadata.columns[Number(value)]) throw new Error("設定JSONの誤差列が元データにありません。シート・ヘッダー行を確認してください。");
    return Number(value);
  };
  let items = saved.series_items || [];
  if (!Array.isArray(items)) throw new Error("設定の系列を確認してください。");
  if (!items.length && saved.series_map_var) {
    items = saved.series_map_var.split(',').filter(pair => pair.trim()).map(pair => {
      const [x, y] = pair.split(':');
      return `x=${x} | y=${y}`;
    });
  } else if (!items.length && saved.x_col && saved.y_col && ['General','Roughness','bar_graph_general'].includes(saved.plot_type)) {
    items = [`x=${saved.x_col} | y=${saved.y_col} | xoff=${saved.x_offset_default || 0} | yoff=${saved.y_offset_default || 0}`];
  }
  if (items.length > 32) throw new Error("設定の系列は32件以内で指定してください。");
  const series = items.map((item, index) => {
    if (typeof item !== "string") throw new Error("設定の系列を確認してください。");
    const fields = fieldsOf(item);
    const x = columnOf(fields.x), y = columnOf(fields.y), result = createSeries(x,y,metadata.columns[y].name,index);
    const encoded = fields.legend_label_b64;
    if (encoded) {
      // series_editor.py uses urlsafe_b64encode for UTF-8 legend text.
      const bytes = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'));
      result.name = new TextDecoder().decode(Uint8Array.from(bytes, c => c.charCodeAt(0)));
    } else result.name = fields.legend_label || saved.series_legend_labels?.[index] || result.name;
    const tupleColor = (token,fallback) => { if(!token)return fallback; const [base,shade,hex]=token.split(':'); return base==='auto'?fallback:hex || color(base,shade,fallback); };
    result.color=tupleColor(fields.line,result.color); result.scatterColor=tupleColor(fields.scatter,'auto');
    result.markerEdgeColor=color(fields.marker_edge_color || general.scatter_edge_base, fields.marker_edge_alpha || general.scatter_edge_shade);
    result.markerFaceColor=color(fields.marker_face_color || general.scatter_face_base, fields.marker_face_alpha || general.scatter_face_shade);
    result.xOffset = fields.xoff ?? 0;
    result.yOffset = fields.yoff ?? 0;
    result.lineWidth = fields.linewidth ?? general.line_width ?? result.lineWidth;
    result.lineAlpha = fields.line_opacity ?? general.line_opacity ?? result.lineAlpha;
    result.markerEdgeAlpha = fields.marker_edge_opacity ?? fields.marker_alpha ?? general.marker_edge_opacity ?? general.scatter_alpha ?? result.markerEdgeAlpha;
    result.markerFaceAlpha = fields.marker_face_opacity ?? fields.marker_alpha ?? general.marker_face_opacity ?? general.scatter_alpha ?? result.markerFaceAlpha;
    const size = fields.size ?? general.scatter_size ?? result.markerSize;
    result.mode=fields.draw_mode || (general.scatter_enabled ? (general.plot_enabled ? 'line+scatter':'scatter'):'line');
    // Desktop Roughness draws both parts even if the series editor says "line".
    if (saved.plot_type === 'Roughness') result.mode = 'line+scatter';
    // Desktop stores zero for the unused point size on a line. The Web
    // renderer validates every size, even for a series without markers.
    if (Number(size) === 0 && result.mode !== 'scatter' && Number(result.lineWidth) > 0) {
      result.mode = 'line';
    } else {
      result.markerSize = size;
    }
    result.marker = fields.marker || general.marker || result.marker;
    result.lineStyle = fields.linestyle || general.linestyle || result.lineStyle;
    const [mode,err,mini,maxi]=(fields.error || 'none:-1:-1:-1').split(':');
    result.errorMode=mode;
    if (mode === 'symmetric') result.error = errorColumn(err);
    if (mode === 'minmax') {
      result.errorMin = errorColumn(mini);
      result.errorMax = errorColumn(maxi);
    }
    if (!['none','symmetric','minmax'].includes(mode) || mode === 'symmetric' && result.error === '' ||
        mode === 'minmax' && (result.errorMin === '' || result.errorMax === '')) throw new Error("設定JSONの誤差列を確認してください。");
    return result;
  });
  if (!series.length && metadata.columns.length >= 2) {
    if (["CV/LSV","CA","CP"].includes(saved.plot_type)) {
      for(let y=1;y<metadata.columns.length && series.length<32;y+=2)series.push(createSeries(y-1,y,metadata.columns[y].name,series.length));
    } else if (["EDX","Raman Spectrum","XPS Survey","XPS Core","Roughness","Raman 3D"].includes(saved.plot_type)) {
      metadata.columns.slice(1,33).forEach(column=>series.push(createSeries(0,column.index,column.name,series.length)));
    } else series.push(createSeries(0, 1, metadata.columns[1].name));
  }
  for(const [i,item] of series.entries())item.yOffset=Number(item.yOffset)+Number(saved.y_offset_start || 0)+i*Number(saved.y_offset_step || 0);
  const xps = saved.xpsfit_options || {}, options = {};
  for (const [key, source] of Object.entries({scatterSize:"scatter_size",scatterEdgeWidth:"scatter_edge_width",scatterAlpha:"scatter_alpha",fitLineColor:"fit_line_color",fitLineWidth:"fit_line_width",bgLineColor:"bg_line_color",bgLineWidth:"bg_line_width"})) if (xps[source] !== undefined) options[key] = xps[source];
  options.scatterEdgeColor = color(xps.scatter_edge_base, xps.scatter_edge_shade, "#2A2A2A");
  options.scatterFaceColor = color(xps.scatter_face_base, xps.scatter_face_shade, "#ffffff");
  options.fills = (saved.fill_items || []).map(item => {
    const fields = fieldsOf(item);
    return {x:columnOf(fields.x),upper:columnOf(fields.y1),lower:columnOf(fields.y2),color:fields.color.split(':')[2],alpha:Number(fields.alpha)};
  });
  if(saved.plot_type==='Particle Histogram')options.diameterColumn=Math.min(2,metadata.columns.length-1);
  axes.dataLineScale = styles.plot_width ?? 1;
  return makeSettings({axes,series,plotType:saved.plot_type,options,annotations:saved.annotations || []}, metadata, saved.header_row || 1);
}

export function sampleCSV() {
  const rows = ["Potential/V,Sample A,Sample B,Sample C"];
  for (let index = 0; index <= 180; index++) {
    const x = index / 150;
    const values = [0, 1, 2].map(series => {
      const center = 0.62 + series * 0.07;
      const onset = 1 - Math.exp(-x / 0.04);
      return (0.22 + series * 0.045) * Math.exp(-(((x - center) / (0.16 + series * 0.01)) ** 2)) * onset + 0.008 * x;
    });
    rows.push([x.toFixed(5), ...values.map(value => value.toFixed(7))].join(","));
  }
  return rows.join("\n");
}
