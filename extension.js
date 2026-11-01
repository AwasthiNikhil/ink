const vscode = require('vscode');
const path = require('path');

const cfg = () => vscode.workspace.getConfiguration('ink');
const rgba = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))},${a})`;

const swatch = (h) => vscode.Uri.parse('data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="6" fill="${h}"/></svg>`));

// ---- decorations ------------------------------------------------------------

const decos = new Map(); // hex -> DecorationType

function options(hex) {
  const o = {
    overviewRulerColor: hex,
    overviewRulerLane: vscode.OverviewRulerLane.Right, // ponytail: minimap markers are not in the extension API
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  };
  const style = cfg().get('style', 'background');
  if (style === 'background') { o.backgroundColor = rgba(hex, cfg().get('opacity', 0.35)); o.borderRadius = '2px'; }
  if (style === 'underline') o.textDecoration = `underline solid ${hex} 2px`;
  if (style === 'border') { o.border = `1px solid ${hex}`; o.borderRadius = '2px'; }
  if (cfg().get('gutterIcon', false)) { o.gutterIconPath = swatch(hex); o.gutterIconSize = 'contain'; }
  return o;
}

const deco = (hex) => decos.get(hex) ||
  decos.set(hex, vscode.window.createTextEditorDecorationType(options(hex))).get(hex);

function restyle() {
  decos.forEach((d) => d.dispose());
  decos.clear();
  vscode.window.visibleTextEditors.forEach(paint);
  emitter.fire();
}

// ---- state ------------------------------------------------------------------
// Highlights live as character offsets so edits can shift them and so they
// serialize straight to JSON. { s, e, label, line } per entry.

const store = new Map(); // uri string -> Map<hex, entry[]>
const names = new Map(); // hex -> user-given category name
let hex = '#ffd600';
let mem; // globalState
let ws;  // workspaceState

const bucket = (key) => store.get(key) || store.set(key, new Map()).get(key);
const entries = (key) => [...(store.get(key) || new Map()).values()].flat().sort((a, b) => a.s - b.s);
const dump = () => JSON.stringify([...store].map(([k, m]) => [k, [...m]]));

function load(json) {
  store.clear();
  (JSON.parse(json) || []).forEach(([k, cols]) => store.set(k, new Map(cols)));
}

const undos = []; // ponytail: whole-store snapshots; fine at highlight scale
const redos = [];

function mutate(fn) {
  const before = dump();
  fn();
  undos.push(before);
  redos.length = 0;
  persist();
}

const persist = () => ws && ws.update('store', cfg().get('persist', 'workspace') === 'workspace' ? dump() : undefined);

// ---- rendering --------------------------------------------------------------

const emitter = new vscode.EventEmitter();
const log = vscode.window.createOutputChannel('Ink');
let status;

const toRange = (doc, x) => new vscode.Range(doc.positionAt(x.s), doc.positionAt(x.e));

function paint(ed) {
  const m = store.get(ed.document.uri.toString());
  decos.forEach((d, h) => ed.setDecorations(d, []));
  if (m) m.forEach((list, h) => ed.setDecorations(deco(h), list.map((x) => toRange(ed.document, x))));
}

function sync(ed = vscode.window.activeTextEditor) {
  if (ed) {
    paint(ed);
    const n = entries(ed.document.uri.toString()).length;
    status.text = `$(paintcan) ${n}`;
    status.tooltip = `${n} highlight${n === 1 ? '' : 's'} in this file`;
    n ? status.show() : status.hide();
  } else {
    status.hide();
  }
  emitter.fire();
}

// ---- tree -------------------------------------------------------------------

const tree = {
  onDidChangeTreeData: emitter.event,
  getTreeItem: (x) => x,
  getChildren(el) {
    if (!el) {
      const counts = new Map([...names.keys()].map((h) => [h, 0]));
      store.forEach((m) => m.forEach((list, h) => counts.set(h, (counts.get(h) || 0) + list.length)));
      return [...counts].filter(([h, n]) => n || names.has(h)).map(([h, n]) => {
        const item = new vscode.TreeItem(names.get(h) || h, vscode.TreeItemCollapsibleState.Expanded);
        item.description = `${n}`;
        item.tooltip = `${h} — F2 to rename`;
        item.iconPath = swatch(h);
        item.contextValue = 'color';
        item.hex = h;
        return item;
      });
    }
    const out = [];
    store.forEach((m, key) => {
      const uri = vscode.Uri.parse(key);
      const doc = vscode.workspace.textDocuments.find((d) => d.uri.toString() === key);
      (m.get(el.hex) || []).forEach((x) => {
        if (doc) { x.label = doc.getText(toRange(doc, x)).replace(/\s+/g, ' ').trim().slice(0, 80); x.line = doc.positionAt(x.s).line; }
        const item = new vscode.TreeItem(x.label || `offset ${x.s}`);
        item.description = `${path.basename(uri.fsPath)}:${(x.line || 0) + 1}`;
        item.command = { command: 'ink.reveal', title: 'Open', arguments: [key, x] };
        out.push(item);
      });
    });
    return out;
  },
};

// ---- picker view ------------------------------------------------------------

let pickerView;

function pickerHtml() {
  const swatches = cfg().get('colors', []).map((c) =>
    `<button class="sw" style="background:${c}" data-c="${c}" title="${c}"></button>`).join('');
  return `<!DOCTYPE html><html><head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
    <style>
      body{font:var(--vscode-font-size)/1.6 var(--vscode-font-family);padding:8px;display:flex;flex-direction:column;gap:8px}
      .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
      #c{width:32px;height:32px;border:none;background:none;padding:0;cursor:pointer;flex:none}
      .sw{width:18px;height:18px;border:1px solid var(--vscode-widget-border,#8886);border-radius:50%;cursor:pointer;padding:0}
      #n{flex:1;min-width:60px;padding:4px 6px;color:var(--vscode-input-foreground);background:var(--vscode-input-background);border:1px solid var(--vscode-input-border,transparent)}
      button#go{padding:5px;color:var(--vscode-button-foreground);background:var(--vscode-button-background);border:none;cursor:pointer}
      .sw.add{background:none;border-style:dashed}
      button#go:hover{background:var(--vscode-button-hoverBackground)}
    </style></head><body>
    <div class="row"><input type="color" id="c" value="${hex}"><input id="n" placeholder="Name (optional)" value="${(names.get(hex) || '').replace(/"/g, '&quot;')}"></div>
    <div class="row">${swatches}<button class="sw add" id="add" title="Add a color"></button></div>
    <button id="go">Highlight selection</button>
    <script>
      const vs=acquireVsCodeApi();
      const NAMES=${JSON.stringify(Object.fromEntries(names)).replace(/</g, '\\u003c')};
      const $ = (id) => document.getElementById(id);
      window.onerror = (m) => vs.postMessage({ error: String(m) });
      const send = (paint) => vs.postMessage({ hex: $('c').value, name: $('n').value.trim(), paint });
      $('go').onclick = () => send(true);
      $('n').onchange = () => send(false); // native: fires on Enter and on blur
      let adding = false;
      $('add').onclick = () => { adding = true; $('c').click(); };
      $('c').onchange = () => { if (adding) { adding = false; vs.postMessage({ addColor: $('c').value }); } };
      $('c').oninput = () => { if (!$('n').value.trim()) $('n').value = NAMES[$('c').value] || ''; };
      document.querySelectorAll('.sw').forEach((b) => {
        b.onclick = () => { $('c').value = b.dataset.c; $('c').oninput(); send(true); };
      });
    </script></body></html>`;
}

const picker = {
  resolveWebviewView(view) {
    pickerView = view;
    view.webview.options = { enableScripts: true };
    view.webview.html = pickerHtml();
    view.webview.onDidReceiveMessage(({ hex: picked, name, paint, error, addColor }) => {
      if (error) return log.appendLine(`picker: ${error}`);
      if (addColor) {
        const list = cfg().get('colors', []);
        if (!list.includes(addColor)) cfg().update('colors', [...list, addColor], vscode.ConfigurationTarget.Global);
        return;
      }
      hex = picked;
      if ((name || '') !== (names.get(hex) || '')) { // '' and unset both mean no name
        name ? names.set(hex, name) : names.delete(hex);
        vscode.window.setStatusBarMessage(name ? `Ink: ${hex} named "${name}"` : `Ink: name cleared for ${hex}`, 3000);
      }
      mem.update('hex', hex);
      mem.update('names', Object.fromEntries(names));
      emitter.fire(); // a name must show even when there is no selection to paint
      if (paint) toggle(hex);
    });
  },
};

// ---- commands ---------------------------------------------------------------

// Selection touching an existing highlight un-highlights it; otherwise paints `h`.
function toggle(h, ed = vscode.window.activeTextEditor) {
  if (!ed) return;
  const doc = ed.document;
  const sels = ed.selections.filter((s) => !s.isEmpty)
    .map((s) => ({ s: doc.offsetAt(s.start), e: doc.offsetAt(s.end) }));
  if (!sels.length) return;
  const m = bucket(doc.uri.toString());
  const hits = (x) => sels.some((s) => s.s < x.e && s.e > x.s);
  mutate(() => {
    if ([...m.values()].some((list) => list.some(hits))) {
      m.forEach((list, c) => m.set(c, list.filter((x) => !hits(x))));
    } else {
      deco(h);
      m.set(h, [...(m.get(h) || []), ...sels.map((x) => ({
        ...x,
        label: doc.getText(toRange(doc, x)).replace(/\s+/g, ' ').trim().slice(0, 80),
        line: doc.positionAt(x.s).line,
      }))]);
    }
  });
  sync(ed);
}

async function reveal(key, x) {
  const doc = await vscode.workspace.openTextDocument(vscode.Uri.parse(key));
  const ed = await vscode.window.showTextDocument(doc);
  const r = toRange(doc, x);
  ed.selection = new vscode.Selection(r.start, r.end);
  ed.revealRange(r, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
}

// Walks the current file, then rolls into the next file that has highlights, wrapping.
function jump(back) {
  const ed = vscode.window.activeTextEditor;
  const key = ed && ed.document.uri.toString();
  if (key) {
    const here = entries(key);
    const at = ed.document.offsetAt(ed.selection.active);
    const x = back ? [...here].reverse().find((y) => y.s < at) : here.find((y) => y.s > at);
    if (x) return reveal(key, x);
  }
  const files = [...store.keys()].filter((k) => entries(k).length).sort();
  if (!files.length) return undefined;
  const at = files.indexOf(key);
  const next = files[((at < 0 ? (back ? 0 : -1) : at) + (back ? -1 : 1) + files.length) % files.length];
  const list = entries(next);
  return reveal(next, back ? list[list.length - 1] : list[0]);
}

// Offsets follow edits: shift past the change, collapse if the edit ate them.
const shift = (o, c) => (o <= c.rangeOffset ? o
  : o >= c.rangeOffset + c.rangeLength ? o + c.text.length - c.rangeLength
    : c.rangeOffset);

function onEdit(ev) {
  const m = store.get(ev.document.uri.toString());
  if (!m || !ev.contentChanges.length) return;
  m.forEach((list, h) => m.set(h, list
    .map((x) => ev.contentChanges.reduce((y, c) => ({ ...y, s: shift(y.s, c), e: shift(y.e, c) }), x))
    .filter((x) => x.e > x.s)));
  persist();
  vscode.window.visibleTextEditors.filter((e) => e.document === ev.document).forEach(paint);
  emitter.fire();
}

function history(stack, other) {
  if (!stack.length) return;
  other.push(dump());
  load(stack.pop());
  persist();
  vscode.window.visibleTextEditors.forEach(paint);
  sync();
}

function activate(ctx) {
  mem = ctx.globalState;
  ws = ctx.workspaceState;
  hex = mem.get('hex', hex);
  Object.entries(mem.get('names', {})).forEach(([k, v]) => names.set(k, v));
  if (cfg().get('persist', 'workspace') === 'workspace') { try { load(ws.get('store', '[]')); } catch { /* ignore */ } }
  status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  status.command = 'ink.view.focus';

  ctx.subscriptions.push(
    status,
    vscode.window.registerTreeDataProvider('ink.view', tree),
    vscode.window.registerWebviewViewProvider('ink.picker', picker),
    vscode.commands.registerCommand('ink.highlight', () => toggle(hex)),
    vscode.commands.registerCommand('ink.next', () => jump(false)),
    vscode.commands.registerCommand('ink.prev', () => jump(true)),
    vscode.commands.registerCommand('ink.undo', () => history(undos, redos)),
    vscode.commands.registerCommand('ink.redo', () => history(redos, undos)),
    vscode.commands.registerCommand('ink.pickColor', () => vscode.commands.executeCommand('ink.picker.focus')),
    vscode.commands.registerCommand('ink.reveal', reveal),
    vscode.commands.registerCommand('ink.rename', async (item) => {
      const h = (item && item.hex) || hex;
      const v = await vscode.window.showInputBox({ prompt: `Name for ${h}`, value: names.get(h) || '' });
      if (v === undefined) return;
      v ? names.set(h, v) : names.delete(h);
      mem.update('names', Object.fromEntries(names));
      if (pickerView) pickerView.webview.html = pickerHtml();
      emitter.fire();
    }),
    vscode.commands.registerCommand('ink.clear', () => {
      const ed = vscode.window.activeTextEditor;
      if (!ed) return;
      mutate(() => store.delete(ed.document.uri.toString()));
      sync(ed);
    }),
    vscode.commands.registerCommand('ink.clearAll', () => { mutate(() => store.clear()); vscode.window.visibleTextEditors.forEach(paint); sync(); }),
    vscode.window.onDidChangeActiveTextEditor(() => sync()),
    vscode.workspace.onDidChangeTextDocument(onEdit),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('ink')) return;
      restyle();
      if (pickerView) pickerView.webview.html = pickerHtml();
      persist();
    }),
  );
  vscode.window.visibleTextEditors.forEach((ed) => sync(ed));
}

module.exports = { activate };
