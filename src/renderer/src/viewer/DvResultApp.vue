<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { DvConnection, DvResult, DvRows } from '@shared/types';
import { DV_QUERY_ROWS, DV_QUERY_ROWS_MAX } from '@shared/types';
import { api, attempt, init, notify, toast } from '../store';
import CatMood from './CatMood.vue';
import CopyName from '../components/CopyName.vue';
import DvDataGrid from './DvDataGrid.vue';
import { fmtMs, fmtNum, words, writeAsk } from './viewer';
import { useVirtualRows } from './virtual';

/**
 * A query result in a window of its own (Open in a window, user 2026-11-30): the same grid as the Query tab — editable
 * when the result is one table's rows, read-only otherwise — with room to read it: Full screen, a second display. Run
 * again and Load more run the statement again; the Query tab keeps its own copy.
 */
const props = defineProps<{ id: string }>();

const conn = ref<DvConnection | null>(null);
const db = ref('');
const table = ref<string | null>(null);
const result = ref<DvResult | null>(null);
const preset = ref<DvRows | null>(null);
const gone = ref(false);
const busy = ref(false);
const askTyped = ref('');
const W = computed(() => words(conn.value?.engine ?? 'mysql'));

async function presetOf(r: DvResult): Promise<DvRows | null> {
  if (!table.value || !conn.value) return null;
  const st = await api.dvStructure(conn.value.id, db.value, table.value);
  return { columns: r.columns, rows: r.rows, total: r.rows.length, primaryKey: st.primaryKey, ms: r.ms };
}

onMounted(async () => {
  await init();
  const spec = await api.dvResultGet(props.id);
  if (!spec) return void (gone.value = true);
  db.value = spec.db;
  table.value = spec.table;
  result.value = spec.result;
  conn.value = (await api.dvConnections()).find((c) => c.id === spec.connId) ?? null;
  if (!conn.value) return void (gone.value = true);
  document.title = `${spec.connName} · ${spec.db} — query result`;
  preset.value = await attempt(() => presetOf(spec.result)) ?? null;
});

/** Runs the statement again, keeping as many rows as are shown now (Load more: 1,000 more). */
async function run(rows: number) {
  if (!conn.value || !result.value || busy.value) return;
  busy.value = true;
  const next = (await attempt(() => api.dvQuery(conn.value!.id, db.value, result.value!.statement, Math.min(DV_QUERY_ROWS_MAX, Math.max(DV_QUERY_ROWS, rows)))))?.[0];
  busy.value = false;
  if (!next) return;
  if (next.error) return notify('error', next.error);
  result.value = next;
  if (table.value) preset.value = (await attempt(() => presetOf(next))) ?? preset.value;
}
const again = () => run(result.value?.rows.length ?? DV_QUERY_ROWS);
const more = () => run((result.value?.rows.length ?? 0) + DV_QUERY_ROWS);

// Full screen: the page's own request; the window follows it, Esc leaves.
const full = ref(false);
const onFull = () => (full.value = !!document.fullscreenElement);
onMounted(() => document.addEventListener('fullscreenchange', onFull));
onBeforeUnmount(() => document.removeEventListener('fullscreenchange', onFull));
const toggleFull = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());

// The read-only table draws only the rows in view, as in the Query tab (TODO §23).
const scroller = ref<HTMLElement | null>(null);
const plain = computed(() => (result.value && !table.value ? result.value : null));
const virt = useVirtualRows(computed(() => plain.value?.rows.length ?? 0), scroller);

async function copy(as: 'csv' | 'json') {
  const r = result.value;
  if (!r) return;
  const text = as === 'csv' ? [r.columns.join(','), ...r.rows.map((row) => row.map((v) => (v === null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))).join(','))].join('\n') : JSON.stringify(r.rows.map((row) => Object.fromEntries(r.columns.map((c, i) => [c, row[i]]))), null, 2);
  await navigator.clipboard.writeText(text);
  notify('success', `Copied as ${as.toUpperCase()}`);
}
</script>

<template>
  <div class="flex h-screen flex-col bg-base-100 text-base-content">
    <div v-if="gone" class="grid flex-1 place-items-center text-sm opacity-60">This result is no longer available: run the query again in DBCatz.</div>
    <template v-else-if="result && conn">
      <header class="flex shrink-0 items-center gap-3 border-b border-base-300/60 px-4 py-2.5">
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-semibold">{{ conn.name }} <span class="font-normal opacity-50">· {{ db }}</span></p>
          <p class="truncate font-mono text-[11px] opacity-55" :title="result.statement">{{ result.statement.replace(/\s+/g, ' ') }}</p>
        </div>
        <button class="btn btn-ghost btn-sm" :disabled="busy" title="Run the query again" @click="again"><span v-if="busy" class="loading loading-spinner loading-xs" />Run again</button>
        <button class="btn btn-sm gap-1.5" :title="full ? 'Leave full screen (Esc)' : 'Full screen'" @click="toggleFull">
          <svg viewBox="0 0 20 20" class="size-3.5" fill="currentColor"><path v-if="!full" d="M3 3.75A.75.75 0 0 1 3.75 3h4a.75.75 0 0 1 0 1.5H4.5v3.25a.75.75 0 0 1-1.5 0v-4Zm9.5 0a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 .75.75v4a.75.75 0 0 1-1.5 0V4.5h-2.25a.75.75 0 0 1-.75-.75ZM3.75 11.5a.75.75 0 0 1 .75.75v3.25h3.25a.75.75 0 0 1 0 1.5h-4a.75.75 0 0 1-.75-.75v-4a.75.75 0 0 1 .75-.75Zm12.5 0a.75.75 0 0 1 .75.75v4a.75.75 0 0 1-.75.75h-4a.75.75 0 0 1 0-1.5h3.25v-3.25a.75.75 0 0 1 .75-.75Z" /><path v-else d="M7.75 3a.75.75 0 0 1 .75.75v4a.75.75 0 0 1-.75.75h-4a.75.75 0 0 1 0-1.5H7V3.75A.75.75 0 0 1 7.75 3Zm4.5 0a.75.75 0 0 1 .75.75V7h3.25a.75.75 0 0 1 0 1.5h-4a.75.75 0 0 1-.75-.75v-4a.75.75 0 0 1 .75-.75ZM3 12.25a.75.75 0 0 1 .75-.75h4a.75.75 0 0 1 .75.75v4a.75.75 0 0 1-1.5 0V13H3.75a.75.75 0 0 1-.75-.75Zm8.5 0a.75.75 0 0 1 .75-.75h4a.75.75 0 0 1 0 1.5H13v3.25a.75.75 0 0 1-1.5 0v-4Z" /></svg>
          {{ full ? 'Exit full screen' : 'Full screen' }}
        </button>
      </header>

      <div class="flex min-h-0 flex-1 flex-col">
        <template v-if="table">
          <div v-if="preset" class="flex min-h-0 flex-1 flex-col"><DvDataGrid :key="preset.rows.length + ':' + preset.ms" :conn="conn" :db="db" :table="table" :preset="preset" @rerun="again" /></div>
          <div v-else class="grid flex-1 place-items-center opacity-60"><span class="loading loading-spinner loading-sm" /></div>
        </template>
        <template v-else>
          <div ref="scroller" class="min-h-0 flex-1 overflow-auto">
            <table class="dv-grid">
              <thead><tr><th class="dv-rownum">#</th><th v-for="c in result.columns" :key="c">{{ c }}</th></tr></thead>
              <tbody>
                <tr v-if="virt.on.value" aria-hidden="true"><td :colspan="result.columns.length + 1" class="!border-0 !p-0" :style="{ height: `${virt.padTop.value}px` }" /></tr>
                <tr v-for="ri in virt.indexes.value" :key="ri" data-vrow><td class="dv-rownum">{{ ri + 1 }}</td><td v-for="(v, ci) in result.rows[ri]" :key="ci" :class="{ 'is-null': v === null }">{{ v === null ? 'NULL' : String(v).length > 200 ? `${String(v).slice(0, 200)}…` : v }}</td></tr>
                <tr v-if="virt.on.value" aria-hidden="true"><td :colspan="result.columns.length + 1" class="!border-0 !p-0" :style="{ height: `${virt.padBottom.value}px` }" /></tr>
                <tr v-if="!result.rows.length"><td :colspan="result.columns.length + 1" class="py-6 text-center text-xs opacity-50">No rows.</td></tr>
              </tbody>
            </table>
          </div>
          <div class="flex h-8 shrink-0 items-center gap-2 border-t border-base-300/60 px-3 text-[11px] opacity-70">
            <span>{{ fmtNum(result.rows.length) }} {{ result.rows.length === 1 ? W.row : W.rows }} · {{ fmtMs(result.ms) }}</span>
            <span class="flex-1" />
            <button class="btn btn-ghost btn-xs" @click="copy('csv')">Copy CSV</button>
            <button class="btn btn-ghost btn-xs" @click="copy('json')">Copy JSON</button>
          </div>
        </template>
        <div v-if="result.more" class="flex h-8 shrink-0 items-center gap-2 border-t border-base-300/60 bg-base-200/50 px-3 text-[11px]">
          <span class="opacity-70">Showing the first {{ fmtNum(result.rows.length) }} {{ W.rows }}: there are more.</span>
          <button v-if="result.rows.length < DV_QUERY_ROWS_MAX" class="btn btn-ghost btn-xs" :disabled="busy" @click="more"><span v-if="busy" class="loading loading-spinner loading-xs" />Load {{ fmtNum(DV_QUERY_ROWS) }} more</button>
          <span v-else class="opacity-70">Narrow the query with WHERE or LIMIT / OFFSET for the rest.</span>
        </div>
      </div>
    </template>
    <div v-else class="grid flex-1 place-items-center opacity-60"><span class="loading loading-spinner" /></div>

    <!-- Ask before a write (Production): the same dialog as the main window -->
    <dialog v-if="writeAsk" open class="modal modal-open" @keydown.esc="writeAsk.resolve(false)">
      <form class="modal-box w-[32rem] max-w-[95vw] space-y-4" @submit.prevent="(!writeAsk.word || askTyped.trim() === writeAsk.word) && (writeAsk.resolve(true), (askTyped = ''))">
        <div class="flex items-start gap-3">
          <span class="grid size-10 shrink-0 place-items-center rounded-xl" :class="writeAsk.tone === 'error' ? 'bg-error/12' : 'bg-warning/12'"><CatMood mood="warning" class="size-8" /></span>
          <div class="min-w-0">
            <h3 class="text-lg font-semibold tracking-tight">{{ writeAsk.title }}</h3>
            <p class="text-sm opacity-65">{{ writeAsk.detail }}</p>
          </div>
        </div>
        <pre v-if="writeAsk.statements.length" class="max-h-48 overflow-auto rounded-lg bg-base-200/60 p-3 font-mono text-[11.5px] whitespace-pre-wrap">{{ writeAsk.statements.join('\n\n') }}</pre>
        <label v-if="writeAsk.word" class="block">
          <span class="label-caps mb-1 block">Type <CopyName :value="writeAsk.word" /> to go ahead</span>
          <input v-model="askTyped" class="input input-sm w-full font-mono" :placeholder="writeAsk.word" spellcheck="false" autocomplete="off" autofocus />
        </label>
        <div class="modal-action">
          <button type="button" class="btn btn-ghost btn-sm" @click="writeAsk.resolve(false); askTyped = ''">Cancel</button>
          <button class="btn btn-sm" :class="writeAsk.tone === 'error' ? 'btn-error' : 'btn-warning'" :disabled="!!writeAsk.word && askTyped.trim() !== writeAsk.word">{{ writeAsk.action }}</button>
        </div>
      </form>
      <div class="modal-backdrop" @click="writeAsk.resolve(false); askTyped = ''" />
    </dialog>

    <div v-if="toast" class="toast toast-end z-50">
      <div role="alert" class="alert alert-soft shadow-lg" :class="{ 'alert-error': toast.kind === 'error', 'alert-success': toast.kind === 'success', 'alert-info': toast.kind === 'info' }">
        <CatMood :mood="toast.kind" class="-my-1 size-8 shrink-0" />
        <span class="max-w-md text-sm">{{ toast.text }}</span>
        <button class="btn btn-ghost btn-xs" @click="toast = null">✕</button>
      </div>
    </div>
  </div>
</template>
