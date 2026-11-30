<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import CatHeart from '../components/CatHeart.vue';
import CatStar from '../components/CatStar.vue';
import HeardFrom from './HeardFrom.vue';
import StarIcon from '../components/StarIcon.vue';
import RatingForm from './RatingForm.vue';
import { SUPPORT_TEXT, openCommunity, openDonate, openRepo } from '../support';
import { api, saveSettings, settings } from '../store';

/**
 * Settings → About: Support Catzoid (Catzoid #94), always there; the heart in the top bar and the corner card lead here.
 * Rating (Catzoid #96): "Your rating" with Edit, or Rate DBCatz; a rating waiting for a connection says so.
 * "How did you hear about DBCatz?" (Catzoid #101): always answerable or changeable here, whatever the corner card did.
 * Star on GitHub (Catzoid #102): the third link, next to Join the community and Support us.
 */
const mine = computed(() => settings.value?.supportRating ?? null);
const queued = computed(() => settings.value?.supportRatingQueued ?? null);
const editing = ref(false);
/** Cancel clears the stars picked (a fresh form). */
const formKey = ref(0);
function stop() {
  editing.value = false;
  formKey.value++;
}
// The team's reply and the status come from the site (Catzoid #96): read again when About opens, and the reply
// counts as seen once shown here (the dot on the top bar's heart goes).
onMounted(() => void api.ratingRefresh().catch(() => undefined));
watch(
  () => mine.value?.repliedAt,
  (at) => {
    if (at && settings.value?.supportReplySeen !== at) void saveSettings({ supportReplySeen: at });
  },
  { immediate: true },
);
const heard = computed(() => settings.value?.supportHeard ?? null);
const heardQueued = computed(() => !!settings.value?.supportHeardQueued);
const heardEditing = ref(false);
/** The answer in words, from the same list the buttons use. */
const heardLabels = ref<Record<string, string>>({});
const SIBLING: Record<string, string> = { devcatz: 'DevCatz', dialcatz: 'DialCatz', docatz: 'DoCatz' };
onMounted(async () => {
  const list = await api.heardSources().catch(() => []);
  heardLabels.value = Object.fromEntries(list.map((x) => [x.id, x.label]));
});
const heardText = computed(() => {
  const h = heard.value;
  if (!h) return '';
  const label = heardLabels.value[h.source] ?? h.source;
  if (h.source === 'catzoid-app' && h.detail) return `${label}: ${SIBLING[h.detail] ?? h.detail}`;
  if (h.source === 'other' && h.detail) return `${label}: “${h.detail}”`;
  return label;
});
const replyDate = computed(() => (mine.value?.repliedAt ? new Date(mine.value.repliedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : ''));
const status = computed(() => {
  const m = mine.value;
  if (!m?.text) return '';
  return { none: '', pending: 'Your review waits for a quick look by the team.', approved: 'Your review is on catzoid.com.', hidden: 'Your review is not shown on the site; your stars still count.' }[m.status];
});
</script>

<template>
  <div id="support-catzoid" class="card scroll-mt-4">
    <div class="card-body gap-4">
      <div class="flex flex-row items-start gap-4">
        <span class="grid size-10 shrink-0 place-items-center rounded-full bg-primary/12 text-[var(--primary-ink,var(--color-primary))]">
          <CatHeart class="size-6" />
        </span>
        <div class="min-w-0 flex-1 space-y-3">
          <div class="space-y-0.5">
            <h2 class="font-semibold">Support Catzoid</h2>
            <p class="text-xs leading-relaxed opacity-65">{{ SUPPORT_TEXT }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-primary btn-sm" @click="openCommunity">Join the community</button>
            <button class="btn btn-sm" @click="openDonate">Support us</button>
            <button class="btn btn-sm gap-1.5" @click="openRepo"><StarIcon />Star on GitHub</button>
          </div>
        </div>
      </div>

      <div class="border-t border-base-300/60 pt-4 sm:pl-14">
        <RatingForm v-if="editing || (!mine && !queued)" :key="formKey" @done="stop" @cancel="stop" />
        <div v-else class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span class="opacity-70">Your rating</span>
          <span class="inline-flex gap-[0.08em] text-[1.15rem]" :aria-label="`${(mine ?? queued)!.rating} out of 5`">
            <CatStar v-for="n in 5" :key="n" class="size-[1.1em]" :fill="(mine ?? queued)!.rating >= n ? 1 : 0" />
          </span>
          <button class="link link-hover text-xs text-[var(--primary-ink,var(--color-primary))]" @click="editing = true">Edit</button>
          <p v-if="queued" class="w-full text-xs opacity-60">Not sent yet: it goes by itself when DBCatz is online.</p>
          <p v-else-if="mine?.text" class="selectable w-full text-xs leading-relaxed opacity-70">“{{ mine.text }}”</p>
          <p v-if="status && !queued" class="w-full text-[11px] opacity-50">{{ status }}</p>
          <div v-if="mine?.reply && !queued" class="mt-1.5 flex w-full gap-2.5 rounded-box bg-base-200/60 px-3 py-2.5">
            <span class="grid size-6 shrink-0 place-items-center rounded-full bg-primary/12 text-[var(--primary-ink,var(--color-primary))]"><CatHeart class="size-4" /></span>
            <div class="min-w-0 space-y-0.5">
              <p class="text-xs font-medium">Reply from the Catzoid team<span v-if="replyDate" class="font-normal opacity-50"> · {{ replyDate }}</span></p>
              <p class="selectable text-xs leading-relaxed whitespace-pre-line opacity-80">{{ mine.reply }}</p>
            </div>
          </div>
        </div>
      </div>

      <div class="border-t border-base-300/60 pt-4 sm:pl-14">
        <div v-if="heardEditing" class="space-y-2.5">
          <p class="text-sm opacity-70">How did you hear about DBCatz?</p>
          <HeardFrom cancel-label="Cancel" @done="heardEditing = false" />
        </div>
        <div v-else-if="!heard" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span class="opacity-70">How did you hear about DBCatz?</span>
          <button class="link link-hover text-xs text-[var(--primary-ink,var(--color-primary))]" @click="heardEditing = true">Answer</button>
        </div>
        <div v-else class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span class="opacity-70">You heard about DBCatz from</span>
          <span class="selectable font-medium">{{ heardText }}</span>
          <button class="link link-hover text-xs text-[var(--primary-ink,var(--color-primary))]" @click="heardEditing = true">Change</button>
          <p v-if="heardQueued" class="w-full text-xs opacity-60">Not sent yet: it goes by itself when DBCatz is online.</p>
        </div>
      </div>
    </div>
  </div>
</template>
