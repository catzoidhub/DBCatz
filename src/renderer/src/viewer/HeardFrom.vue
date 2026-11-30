<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { HeardSource } from "@shared/types";
import { api, notify, settings } from "../store";

/**
 * "How did you hear about DBCatz?" (Catzoid #101, as DevCatz): the answers as one-click buttons, shuffled except Other,
 * which stays last (Other opens a short text and Send). "Another Catzoid app" shows only when one is installed; with two
 * or more it opens their names to pick from (the app's id goes along). Clicking an answer sends it; Skip / Cancel sends
 * nothing. Used by the corner card and Settings → About, the same in every Catzoid app.
 */
const props = withDefaults(
  defineProps<{ compact?: boolean; cancelLabel?: string }>(),
  { compact: false, cancelLabel: "Skip" },
);
const emit = defineEmits<{ done: [answered: boolean] }>();
const MAX = 200;

type Choice = { source: string; detail: string | null; label: string };
const siblings = ref<{ id: string; name: string }[]>([]);
const sources = ref<HeardSource[]>([]);
onMounted(async () => {
  const [list, apps] = await Promise.all([
    api.heardSources().catch(() => []),
    api.heardSiblings().catch(() => []),
  ]);
  siblings.value = apps;
  sources.value = list;
});

/** Shuffled once per opening (a random rank per answer), so no answer wins by being first; Other last. */
const rank = new Map<string, number>();
const rankOf = (c: Choice) => {
  const k = `${c.source}:${c.detail ?? ""}`;
  if (!rank.has(k)) rank.set(k, Math.random());
  return rank.get(k)!;
};
const choices = computed<Choice[]>(() => {
  const out: Choice[] = [];
  let other: Choice | null = null;
  for (const s of sources.value) {
    if (s.id === "other")
      other = { source: "other", detail: null, label: s.label };
    else if (s.id !== "catzoid-app" || siblings.value.length)
      out.push({ source: s.id, detail: null, label: s.label });
  }
  out.sort((a, b) => rankOf(a) - rankOf(b));
  return [...out, ...(other ? [other] : [])];
});

const mine = computed(() => settings.value?.supportHeard ?? null);
/** The answer that needs one more step: Other (its text) or Another Catzoid app (which one, when several). */
const open = ref<null | "other" | "catzoid-app">(null);
const text = ref(
  mine.value?.source === "other" ? (mine.value.detail ?? "") : "",
);
const busy = ref<string | null>(null);
const error = ref("");
const preview = ref<string | null>(null);
const picked = (c: Choice) =>
  open.value ? open.value === c.source : mine.value?.source === c.source;

async function send(c: Choice) {
  if (busy.value) return;
  if (c.source === "catzoid-app" && !c.detail && siblings.value.length === 1)
    c = { ...c, detail: siblings.value[0].id };
  if (
    (c.source === "other" && open.value !== "other") ||
    (c.source === "catzoid-app" && !c.detail)
  ) {
    open.value = c.source as "other" | "catzoid-app";
    preview.value = null;
    return;
  }
  busy.value = `${c.source}:${c.detail ?? ""}`;
  error.value = "";
  try {
    const detail = c.source === "other" ? text.value.trim() || null : c.detail;
    const r = await api.heardSend(c.source, detail);
    if (r.queued)
      notify(
        "info",
        "No connection: your answer goes by itself when DBCatz is online.",
      );
    emit("done", true);
  } catch (e) {
    error.value = (e as Error).message.replace(
      /^Error invoking remote method '[^']+': (Error: )?/,
      "",
    );
  } finally {
    busy.value = null;
  }
}

async function togglePreview() {
  if (preview.value !== null) return void (preview.value = null);
  const src =
    open.value === "other"
      ? "other"
      : open.value === "catzoid-app"
        ? "catzoid-app"
        : "<the answer you click>";
  const detail =
    open.value === "other"
      ? text.value.trim() || null
      : open.value === "catzoid-app"
        ? "<the app you click>"
        : null;
  preview.value = await api.heardPreview(src, detail).catch(() => "");
}
</script>

<template>
  <div class="space-y-2.5">
    <div
      v-if="!sources.length"
      class="flex items-center gap-2 text-xs opacity-60"
    >
      <span class="loading loading-spinner loading-xs" />Loading the answers…
    </div>
    <div v-else class="flex flex-wrap gap-1.5">
      <button
        v-for="c in choices"
        :key="`${c.source}:${c.detail ?? ''}`"
        type="button"
        class="btn btn-sm h-auto min-h-8 py-1 text-xs font-normal"
        :class="picked(c) ? 'btn-primary' : 'btn-outline border-base-300'"
        :disabled="!!busy"
        @click="send(c)"
      >
        <span
          v-if="busy === `${c.source}:${c.detail ?? ''}`"
          class="loading loading-spinner loading-xs"
        />{{ c.label }}
      </button>
    </div>

    <div
      v-if="open === 'catzoid-app'"
      class="flex flex-wrap items-center gap-1.5"
    >
      <span class="text-xs opacity-60">Which one?</span>
      <button
        v-for="a in siblings"
        :key="a.id"
        type="button"
        class="btn btn-sm btn-outline border-base-300 h-auto min-h-8 py-1 text-xs font-normal"
        :class="{
          'btn-primary': mine?.source === 'catzoid-app' && mine.detail === a.id,
        }"
        :disabled="!!busy"
        @click="send({ source: 'catzoid-app', detail: a.id, label: a.name })"
      >
        <span
          v-if="busy === `catzoid-app:${a.id}`"
          class="loading loading-spinner loading-xs"
        />{{ a.name }}
      </button>
    </div>

    <form
      v-if="open === 'other'"
      class="flex gap-1.5"
      @submit.prevent="send({ source: 'other', detail: null, label: '' })"
    >
      <input
        v-model="text"
        class="input input-sm min-w-0 flex-1"
        :maxlength="MAX"
        placeholder="Where was it? (optional)"
        autofocus
      />
      <button type="submit" class="btn btn-primary btn-sm" :disabled="!!busy">
        <span v-if="busy" class="loading loading-spinner loading-xs" />Send
      </button>
    </form>

    <p v-if="error" class="text-xs text-error">{{ error }}</p>

    <div
      class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs"
    >
      <button
        type="button"
        class="link link-hover opacity-60"
        @click="togglePreview"
      >
        {{ preview !== null ? "Hide what is sent" : "Preview what is sent" }}
      </button>
      <button
        type="button"
        class="link link-hover opacity-60"
        :disabled="!!busy"
        @click="emit('done', false)"
      >
        {{ props.cancelLabel }}
      </button>
    </div>
    <div v-if="preview !== null" class="space-y-1">
      <pre
        class="selectable max-h-40 overflow-auto rounded-box bg-base-200/70 px-2.5 py-2 font-mono text-[11px] leading-snug"
        >{{ preview }}</pre>
      <p class="text-[11px] leading-relaxed opacity-55">
        Sent to catzoid.com only when you click an answer, and counted there,
        never published. {{ props.cancelLabel }} sends nothing.
      </p>
    </div>
  </div>
</template>
