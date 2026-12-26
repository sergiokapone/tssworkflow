'use strict';
// node tests/filesCheck.vscode-stub.test.js [path/to/extension]
// filesAndLabels.js: the delayed check of the file paths has a timer per document. A change of another document must not cancel it,
// a document that is not TeX does not start it, a closed document is not checked later.
const path = require('path'), assert = require('assert'), Module = require('module');
const ext = path.resolve(process.argv[2] || require('./_ext'));

const on = {}; // event name -> listeners
const checked = [];
const disposable = { dispose() {} };
// every member that the test does not care about: callable, constructible, returns a disposable
const any = (own) => new Proxy(own, { get: (t, k) => (k in t ? t[k] : /^onDid/.test(String(k)) ? (f) => { (on[k] = on[k] || []).push(f); return disposable; } : () => disposable) });
const vs = {
  DiagnosticSeverity: {}, CodeActionKind: {}, TreeItemCollapsibleState: {},
  EventEmitter: class { constructor() { this.event = () => disposable; } fire() {} dispose() {} },
  languages: any({ createDiagnosticCollection: () => ({ set: (uri) => { checked.push(path.basename(uri.fsPath)); }, delete() {}, dispose() {} }) }),
  window: any({ createTreeView: () => any({}) }),
  commands: any({}), env: { language: 'uk' }, Uri: { file: (f) => ({ fsPath: f }) },
  workspace: any({ textDocuments: [], workspaceFolders: [], getConfiguration: () => ({ get: (k, d) => (k === 'diagnostics' ? false : d) }), findFiles: async () => [] })
};
const orig = Module._load;
Module._load = function (request) { return request === 'vscode' ? vs : orig.apply(this, arguments); };

const doc = (name, languageId) => ({ languageId, fileName: '/p/' + name, uri: { fsPath: '/p/' + name, toString: () => 'file:///p/' + name }, lineCount: 1, getText: () => '' });
const fire = (name, arg) => (on[name] || []).forEach((f) => f(arg));
const change = (d) => fire('onDidChangeTextDocument', { document: d, contentChanges: [] });

(async () => {
  require(path.join(ext, 'filesAndLabels')).register({ subscriptions: [] }, {});
  const main = doc('main.tex', 'latex'), ch = doc('Ch.tex', 'latex'), out = doc('output', 'Log'), closed = doc('closed.tex', 'latex');
  change(main); change(main); change(closed); change(ch); change(out);
  fire('onDidCloseTextDocument', closed);
  assert.deepStrictEqual(checked, [], 'the check is delayed');
  await new Promise((r) => setTimeout(r, 700));
  assert.deepStrictEqual(checked.sort(), ['Ch.tex', 'main.tex'], 'each changed TeX document once, not the closed one');
  console.log('filesCheck: all ok');
  process.exit(0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
