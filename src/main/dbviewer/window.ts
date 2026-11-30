import { app, BrowserWindow, Menu, nativeTheme, screen, type MenuItemConstructorOptions } from 'electron';
import { join } from 'node:path';
import { isLinux, isWin } from '../platform';
import { store } from '../store';
import type { DvResultWindowSpec } from '@shared/types';

/** Windows and Linux: no menu bar, the system buttons drawn over the tab strip (titleBarOverlay), the ☰ menu. */
const overlay = isWin || isLinux;

/**
 * The DBCatz window: one window with a tab per connection. Opening a
 * connection focuses its tab when it is already open. The application menu's
 * File / Database / Table / Query items reach the window as `viewer:command`.
 */

let win: BrowserWindow | null = null;
const preload = join(__dirname, '../preload/index.js');

export type ViewerCommand =
  | 'newConnection'
  | 'openConnection'
  | 'closeTab'
  | 'export'
  | 'import'
  | 'backup'
  | 'refresh'
  | 'dbCreate'
  | 'dbDrop'
  | 'dbFlush'
  | 'tableCreate'
  | 'tableStructure'
  | 'tableData'
  | 'tableRename'
  | 'tableDuplicate'
  | 'tableTruncate'
  | 'tableDrop'
  | 'tableExport'
  | 'tableCopyName'
  | 'tableCopyDdl'
  | 'rowInsert'
  | 'rowDelete'
  | 'queryNew'
  | 'queryRun'
  | 'queryFormat'
  | 'keyNew'
  | 'keyDelete'
  | 'filter'
  | 'logs'
  | 'disconnect'
  | 'nextTab'
  | 'prevTab'
  | 'settings'
  | 'about'
  | 'checkUpdates'
  | 'reportBug'
  | 'sendFeedback'
  | 'dbPick'
  | 'askAi'
  | 'navBack'
  | 'navForward'
  | 'askDbcatz'
  | 'selectAll'
  | 'tablesExport'
  | 'tablesCopyNames'
  | 'tablesCopyDdl'
  | 'tablesCount'
  | 'tablesOptimize'
  | 'tablesTruncate'
  | 'tablesDrop';

export function send(command: ViewerCommand, table?: string): void {
  if (win && !win.isDestroyed()) win.webContents.send('viewer:command', { command, table });
}

/** Opens the viewer at a connection (`null`: the New connection screen), optionally at one of its databases. */
/** Where a dbcatz:// link points inside a connection: a table, and a first row filter column = value. */
export interface ViewerTarget {
  table?: string;
  col?: string;
  val?: string;
}

/**
 * Windows: the minimize / maximize / close buttons on a neutral block in the theme's colours (on the page's own
 * background they vanish in dark mode), as tall as the tab strip; repainted when the theme changes. As DevCatz.
 */
function titleBarOverlay(): { color: string; symbolColor: string; height: number } {
  // Linux (GNOME): the buttons bring their own round grey backgrounds, so no strip behind them (as DevCatz and DoCatz).
  if (isLinux) return { color: '#00000000', symbolColor: nativeTheme.shouldUseDarkColors ? '#e5e7eb' : '#1f2937', height: 52 };
  return nativeTheme.shouldUseDarkColors ? { color: '#2b2d34', symbolColor: '#e5e7eb', height: 52 } : { color: '#e7e8ec', symbolColor: '#1f2937', height: 52 };
}
if (overlay) nativeTheme.on('updated', () => win && !win.isDestroyed() && win.setTitleBarOverlay(titleBarOverlay()));

/**
 * Where the window was (Catzoid #95, as DevCatz): closing it ends its renderer, so it opens again at the size and place
 * it had. x / y only while they still fit a screen (a display unplugged meanwhile), else the size alone.
 */
interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
  maximized?: boolean;
}
const BOUNDS = 'windowBounds';
const DEFAULT_SIZE = { width: 1240, height: 780 };
function savedBounds(): { x?: number; y?: number; width: number; height: number } {
  const b = store.extra<Bounds>(BOUNDS);
  if (!b || ![b.x, b.y, b.width, b.height].every(Number.isFinite) || b.width < 860 || b.height < 520) return DEFAULT_SIZE;
  const area = screen.getDisplayMatching(b).workArea;
  const fits = b.x >= area.x - 50 && b.y >= area.y - 50 && b.x + b.width <= area.x + area.width + 50 && b.y + b.height <= area.y + area.height + 50;
  return fits ? { x: b.x, y: b.y, width: b.width, height: b.height } : { width: b.width, height: b.height };
}
function saveBounds(w: BrowserWindow): void {
  try {
    const maximized = w.isMaximized();
    store.setExtra(BOUNDS, { ...(maximized ? w.getNormalBounds() : w.getBounds()), maximized });
  } catch {
    /* already gone */
  }
}

/** Brings the window up as it is, without changing what it shows; opens it when closed. */
export function showViewer(): void {
  if (win && !win.isDestroyed()) {
    win.show();
    win.focus();
  } else openViewer(null);
}

export function openViewer(connId: string | null, db?: string, target: ViewerTarget = {}): void {
  if (win && !win.isDestroyed()) {
    win.show();
    win.focus();
    win.webContents.send('viewer:open', { connId, db: db ?? null, table: target.table ?? null, col: target.col ?? null, val: target.val ?? null });
    return;
  }
  win = new BrowserWindow({
    ...savedBounds(),
    minWidth: 860,
    minHeight: 520,
    title: 'DBCatz',
    ...(overlay
      ? {
          // Windows and Linux: the tab strip is the title bar; the system buttons sit over its right end (Catzoid #76).
          titleBarStyle: 'hidden' as const,
          titleBarOverlay: titleBarOverlay(),
          backgroundColor: nativeTheme.shouldUseDarkColors ? '#1d1f24' : '#f6f7f9',
        }
      : {
          titleBarStyle: 'hiddenInset' as const,
          trafficLightPosition: { x: 16, y: 18 },
          backgroundColor: '#00000000',
          vibrancy: 'sidebar' as const,
        }),
    show: false,
    webPreferences: { preload, sandbox: false, contextIsolation: true },
  });
  const w = win;
  w.once('ready-to-show', () => {
    if (store.extra<Bounds>(BOUNDS)?.maximized) w.maximize();
    w.show();
  });
  // Closing ends the renderer (the main process keeps jobs, MCatzP, Logs, History and the open tabs): remember where it was.
  w.on('close', () => saveBounds(w));
  w.webContents.on('render-process-gone', (_e, d) => console.error(`DBCatz renderer gone: ${d.reason} (exit ${d.exitCode})`));
  w.webContents.on('did-start-navigation', (d) => {
    if (d.isMainFrame) console.log(`DBCatz navigation: ${d.url}`);
  });
  w.webContents.on('unresponsive', () => console.warn('DBCatz renderer unresponsive'));
  // Back / forward: a three-finger swipe (System Settings → Trackpad → Swipe between pages) and Windows' browser keys / mouse buttons.
  w.on('swipe', (_e, direction) => {
    if (direction === 'right') send('navBack');
    else if (direction === 'left') send('navForward');
  });
  w.on('app-command', (_e, cmd) => {
    if (cmd === 'browser-backward') send('navBack');
    else if (cmd === 'browser-forward') send('navForward');
  });
  w.on('closed', () => {
    if (win === w) win = null;
  });
  const extra = (['table', 'col', 'val'] as const).filter((k) => target[k] !== undefined).map((k) => `&${k}=${encodeURIComponent(target[k]!)}`).join('');
  const hash = `viewer=${encodeURIComponent(connId ?? '')}${db ? `&db=${encodeURIComponent(db)}` : ''}${extra}`;
  if (process.env.ELECTRON_RENDERER_URL) void w.loadURL(`${process.env.ELECTRON_RENDERER_URL}#${hash}`);
  else void w.loadFile(join(__dirname, '../renderer/index.html'), { hash });
}

export const viewerWindow = () => (win && !win.isDestroyed() ? win : null);

/**
 * Query results in windows of their own (user, 2026-11-30): a big result is easier to read on its own, full screen or on
 * a second display. Each window gets its spec once through `#result=<id>`; the rows stay in main only while it is open.
 */
const results = new Map<string, DvResultWindowSpec>();
let resultSeq = 0;
export const resultSpec = (id: string): DvResultWindowSpec | null => results.get(id) ?? null;
export function openResultWindow(spec: DvResultWindowSpec): void {
  const id = `r${++resultSeq}`;
  results.set(id, spec);
  const near = viewerWindow()?.getBounds();
  const w = new BrowserWindow({
    width: Math.max(900, Math.round((near?.width ?? 1240) * 0.9)),
    height: Math.max(560, Math.round((near?.height ?? 780) * 0.85)),
    minWidth: 600,
    minHeight: 360,
    title: `${spec.connName} · ${spec.db} — query result`,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1d1f24' : '#f6f7f9',
    fullscreenable: true,
    show: false,
    webPreferences: { preload, sandbox: false, contextIsolation: true },
  });
  // Windows / Linux: no menu bar on it (the app's menu belongs to the main window).
  if (overlay) w.removeMenu();
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => results.delete(id));
  if (process.env.ELECTRON_RENDERER_URL) void w.loadURL(`${process.env.ELECTRON_RENDERER_URL}#result=${id}`);
  else void w.loadFile(join(__dirname, '../renderer/index.html'), { hash: `result=${id}` });
}

export function closeViewer(): void {
  if (win && !win.isDestroyed()) win.close();
}

const item = (label: string, command: ViewerCommand, accelerator?: string, extra: Partial<MenuItemConstructorOptions> = {}): MenuItemConstructorOptions => ({ label, accelerator, click: () => send(command), ...extra });
const sep: MenuItemConstructorOptions = { type: 'separator' };
/** Exit (Windows / Linux): DBCatz's own quit, so a downloaded Linux .deb update can install first (index.ts userQuit). */
let quitHandler: () => void = () => app.quit();
export function setQuitHandler(f: () => void): void {
  quitHandler = f;
}

function viewerMenu(): MenuItemConstructorOptions[] {
  // Windows / Linux have no app menu: Settings… and Exit end File, the update item and About end Help (as DialCatz
  // and DevCatz, user 2026-11-20). macOS keeps the DBCatz menu.
  return [
    ...(overlay
      ? []
      : [
          {
            label: app.name,
            submenu: [item('About DBCatz', 'about'), item(updateLabel, 'checkUpdates'), sep, item('Settings…', 'settings', 'CmdOrCtrl+,'), sep, { role: 'services' }, sep, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, sep, { role: 'quit' }],
          } as MenuItemConstructorOptions,
        ]),
    {
      label: 'File',
      submenu: [
        item('New Connection…', 'newConnection', 'CmdOrCtrl+N'),
        item('Open Connection…', 'openConnection', 'CmdOrCtrl+O'),
        sep,
        item('New Query Tab', 'queryNew', 'CmdOrCtrl+T'),
        item('Close Tab', 'closeTab', 'CmdOrCtrl+W'),
        sep,
        item('Export…', 'export', 'CmdOrCtrl+E'),
        item('Import…', 'import', 'CmdOrCtrl+I'),
        item('Backup as .tar.gz…', 'backup', 'CmdOrCtrl+Shift+B'),
        ...(overlay ? [sep, item('Settings…', 'settings', 'CmdOrCtrl+,'), sep, { label: 'Exit', accelerator: 'CmdOrCtrl+Q', click: () => quitHandler() } as MenuItemConstructorOptions] : []),
      ],
    },
    {
      // Select All goes to the window: text fields select their text, the table list its tables.
      label: 'Edit',
      submenu: [{ role: 'undo' }, { role: 'redo' }, sep, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'pasteAndMatchStyle' }, { role: 'delete' }, item('Select All', 'selectAll', 'CmdOrCtrl+A')],
    },
    {
      label: 'Database',
      submenu: [item('Choose Database…', 'dbPick', 'CmdOrCtrl+P'), sep, item('Refresh', 'refresh', 'CmdOrCtrl+R'), item('Show Logs', 'logs', 'CmdOrCtrl+L'), item('Disconnect', 'disconnect'), sep, item('Create Database…', 'dbCreate', 'CmdOrCtrl+Shift+N'), item('Flush Keys…', 'dbFlush'), sep, item('Drop Database…', 'dbDrop')],
    },
    {
      label: 'Table',
      submenu: [
        item('Create Table…', 'tableCreate', 'CmdOrCtrl+Shift+T'),
        sep,
        item('Show Data', 'tableData', 'CmdOrCtrl+1'),
        item('Show Structure', 'tableStructure', 'CmdOrCtrl+2'),
        item('Filter Rows', 'filter', 'CmdOrCtrl+F'),
        sep,
        item('Insert Row', 'rowInsert', 'CmdOrCtrl+Shift+I'),
        item('Delete Selected Rows', 'rowDelete', 'CmdOrCtrl+Backspace'),
        sep,
        item('Copy Table Name', 'tableCopyName'),
        item('Copy CREATE Statement', 'tableCopyDdl'),
        item('Export Table…', 'tableExport'),
        sep,
        item('Duplicate Table…', 'tableDuplicate'),
        item('Rename Table…', 'tableRename'),
        item('Truncate Table…', 'tableTruncate'),
        item('Drop Table…', 'tableDrop'),
      ],
    },
    {
      label: 'Query',
      submenu: [item('Run', 'queryRun', 'CmdOrCtrl+Return'), item('Run (alternative)', 'queryRun', 'CmdOrCtrl+Enter', { visible: false }), item('Format SQL', 'queryFormat', 'CmdOrCtrl+Shift+F'), item('Ask AI…', 'askAi', 'CmdOrCtrl+Shift+K'), item('Ask DBCatz…', 'askDbcatz', 'CmdOrCtrl+K'), sep, item('New Query Tab', 'queryNew', 'CmdOrCtrl+T')],
    },
    { role: 'viewMenu' },
    { label: 'Go', submenu: [item('Back', 'navBack', 'CmdOrCtrl+['), item('Forward', 'navForward', 'CmdOrCtrl+]')] },
    {
      role: 'windowMenu',
      submenu: overlay
        ? [{ role: 'minimize' }, sep, item('Next Tab', 'nextTab', 'Ctrl+Tab'), item('Previous Tab', 'prevTab', 'Ctrl+Shift+Tab')]
        : [{ role: 'minimize' }, { role: 'zoom' }, sep, item('Next Tab', 'nextTab', 'Ctrl+Tab'), item('Previous Tab', 'prevTab', 'Ctrl+Shift+Tab'), sep, { role: 'front' }],
    },
    { role: 'help', submenu: [item('Report a Bug…', 'reportBug'), item('Send Feedback…', 'sendFeedback'), ...(overlay ? [sep, item(updateLabel, 'checkUpdates'), item('About DBCatz', 'about')] : [])] },
  ];
}

let viewerActive = false;
/** "Check for Updates…", or "Update Available…" while one waits (Catzoid #54). */
let updateLabel = 'Check for Updates…';
export function setUpdateLabel(label: string): void {
  if (label === updateLabel) return;
  updateLabel = label;
  Menu.setApplicationMenu(Menu.buildFromTemplate(viewerMenu()));
}
/**
 * Windows: the window has no menu bar (titleBarStyle 'hidden' for the title bar overlay), and Electron registers no
 * menu accelerators for such a window. The header's ☰ button opens the same menu here, and the window sends its
 * unhandled shortcuts to menuKey(), so every menu command and shortcut works as on the Mac.
 */
export function appMenuPopup(x: number, y: number): void {
  const w = viewerWindow();
  if (w) Menu.getApplicationMenu()?.popup({ window: w, x: Math.round(x), y: Math.round(y) });
}

/** "CmdOrCtrl+Shift+N" → "ctrl+shift+n" (the form the window builds from a key press). */
const normal = (acc: string) =>
  acc.split('+').map((p) => p.toLowerCase()).map((p) => (p === 'cmdorctrl' || p === 'commandorcontrol' || p === 'control' ? 'ctrl' : p === 'return' ? 'enter' : p === 'option' ? 'alt' : p)).sort((a, b) => order(a) - order(b) || 0).join('+');
const order = (p: string) => ['ctrl', 'alt', 'shift'].indexOf(p) + 1 || 9;

/** The menu's own items with a shortcut (not roles: text editing keys stay the page's). */
function menuItems(): { key: string; item: Electron.MenuItem }[] {
  const out: { key: string; item: Electron.MenuItem }[] = [];
  const walk = (m: Electron.Menu) =>
    m.items.forEach((i) => {
      if (i.submenu) walk(i.submenu);
      else if (i.accelerator && !i.role && i.visible !== false) out.push({ key: normal(String(i.accelerator)), item: i });
    });
  const m = Menu.getApplicationMenu();
  if (m) walk(m);
  return out;
}
export const menuShortcuts = (): string[] => [...new Set(menuItems().map((x) => x.key))];
export function menuKey(key: string): void {
  const w = viewerWindow();
  const hit = menuItems().find((x) => x.key === key && x.item.enabled);
  if (w && hit) hit.item.click(undefined, w, w.webContents);
}

export function applyMenu(viewer: boolean): void {
  if (viewerActive === viewer && Menu.getApplicationMenu()) return;
  void viewer;
  viewerActive = viewer;
  Menu.setApplicationMenu(Menu.buildFromTemplate(viewerMenu()));
}

/** A table's right-click menu in the sidebar; choices arrive as commands with the table. Several picked: the bulk menu. */
export function tableMenu(table: string, kind: 'table' | 'view' | 'collection' | 'index', selection?: { tables: string[]; readOnly: boolean; sql: boolean }): void {
  const w = viewerWindow();
  if (!w) return;
  if (selection && selection.tables.length > 1) {
    const n = selection.tables.length;
    const noun = kind === 'collection' ? 'Collections' : kind === 'index' ? 'Indices' : 'Tables';
    const b = (label: string, command: ViewerCommand, extra: Partial<MenuItemConstructorOptions> = {}) => ({ label, click: () => w.webContents.send('viewer:command', { command, tables: selection.tables }), ...extra });
    const ro = selection.readOnly ? { enabled: false, sublabel: 'Read-only connection' } : {};
    Menu.buildFromTemplate([
      { label: `${n} ${noun} Selected`, enabled: false },
      sep,
      b(`Export ${n} ${noun}…`, 'tablesExport'),
      b('Copy Names', 'tablesCopyNames'),
      ...(selection.sql ? [b('Copy CREATE Statements', 'tablesCopyDdl'), b('Count Rows', 'tablesCount'), b(`Optimize ${n} ${noun}…`, 'tablesOptimize', ro)] : []),
      sep,
      b(`Truncate ${n} ${noun}…`, 'tablesTruncate', ro),
      b(`Drop ${n} ${noun}…`, 'tablesDrop', ro),
    ]).popup({ window: w });
    return;
  }
  const t = (label: string, command: ViewerCommand) => ({ label, click: () => w.webContents.send('viewer:command', { command, table }) });
  const noun = kind === 'collection' ? 'Collection' : kind === 'index' ? 'Index' : kind === 'view' ? 'View' : 'Table';
  Menu.buildFromTemplate([
    t('Show Data', 'tableData'),
    t('Show Structure', 'tableStructure'),
    sep,
    t('Copy Name', 'tableCopyName'),
    t(`Copy CREATE Statement`, 'tableCopyDdl'),
    t(`Export ${noun}…`, 'tableExport'),
    sep,
    ...(kind === 'view' ? [] : [t(`Duplicate ${noun}…`, 'tableDuplicate')]),
    t(`Rename ${noun}…`, 'tableRename'),
    ...(kind === 'view' ? [] : [t(`Truncate ${noun}…`, 'tableTruncate')]),
    t(`Drop ${noun}…`, 'tableDrop'),
  ]).popup({ window: w });
}

app.on('browser-window-focus', () => applyMenu(true));
