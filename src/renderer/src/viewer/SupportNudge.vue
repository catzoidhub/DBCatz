<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import CatHeart from '../components/CatHeart.vue';
import HeardFrom from './HeardFrom.vue';
import StarIcon from '../components/StarIcon.vue';
import RatingForm from './RatingForm.vue';
import { aiOn, saveSettings, settings } from '../store';
import { openCommunity, openDonate, openRepo, querySucceeded } from '../support';

/**
 * Support Catzoid, asked once at a good moment (Catzoid #94): a small card in the corner, never a modal. Only after
 * real use — 7 days after the first run, with a query run without an error, a few minutes into this session — and
 * never over a dialog. Not now asks once more, 60 days later at the earliest; Don't show again, joining or donating
 * ends it. Settings → About keeps the links whatever the answer.
 *
 * The same card, step by step, never two asks at once:
 *  · `ask` — the donation ask with the stars (Catzoid #96);
 *  · `heard` — after a rating: "Thanks! One last thing: how did you hear about DBCatz?" (Catzoid #101), one click or
 *    Skip; left out when it was answered already;
 *  · `thanks` — the last step (Catzoid #102): thanks, and only for 4–5 stars "Star DBCatz on GitHub" next to Close.
 * The question alone, once (`only`): when the card comes back after Not now (in place of the donation ask), and for an
 * install that rated before the question existed. Don't show again: never asked here, About only.
 */
const DAY = 86_400_000;
const opened = Date.now();
const now = ref(Date.now());
const tick = setInterval(() => (now.value = Date.now()), 60_000);
onBeforeUnmount(() => clearInterval(tick));

type Step = 'ask' | 'heard' | 'thanks';
const shown = ref(false);
const step = ref<Step>('ask');
/** The question on its own (no donation ask, no stars). */
const only = ref(false);
/** The stars just given here, or the earlier rating for the question-only card: 4–5 offer the GitHub star. */
const stars = ref(0);
/** Rating in the card (Catzoid #96): stars picked → the review box replaces the buttons; Cancel brings them back. */
const rating = ref(false);
const formKey = ref(0);

// Ask DBCatz's ✦ button sits in the same corner when AI is on: the card goes above it.
const askOn = aiOn('ask');
const s = computed(() => settings.value);
const heardOpen = computed(() => !!s.value && !s.value.supportHeard && !s.value.supportHeardAsked && !s.value.supportNever);
const comeback = computed(() => (s.value?.supportLater ?? 0) === 1 && now.value - (s.value?.supportLaterAt ?? 0) >= 60 * DAY);
const due = computed<null | 'ask' | 'heard'>(() => {
  const x = s.value;
  if (!x || !x.supportSince || now.value - x.supportSince < 7 * DAY) return null;
  // Rated before the question existed (the card is off since): the question alone, once.
  if (x.supportOff) return x.supportRating && heardOpen.value ? 'heard' : null;
  const later = x.supportLater ?? 0;
  if (later >= 2 || (later === 1 && !comeback.value)) return null;
  // Back after Not now: the question once, in place of the donation ask.
  return later === 1 && heardOpen.value ? 'heard' : 'ask';
});
watch(
  [due, querySucceeded, now],
  () => {
    if (shown.value || !due.value || !querySucceeded.value || now.value - opened < 3 * 60_000) return;
    if (document.querySelector('dialog[open], .modal-open')) return;
    only.value = due.value === 'heard';
    step.value = only.value ? 'heard' : 'ask';
    stars.value = only.value ? (s.value?.supportRating?.rating ?? 0) : 0;
    shown.value = true;
  },
  { immediate: true },
);

function rated(_sent: boolean, n: number) {
  stars.value = n;
  // Off for good whatever happened: a rating sent turns it off in the main process too, but one queued offline does not.
  void saveSettings({ supportOff: true });
  step.value = heardOpen.value ? 'heard' : 'thanks';
}
function unrate() {
  rating.value = false;
  formKey.value++;
}

/** The question answered or skipped: never asked by the card again (About keeps it). Alone, it also uses up Not now. */
async function heard(answered: boolean) {
  const later = only.value && !s.value?.supportOff ? { supportLater: 2, supportLaterAt: Date.now() } : {};
  await saveSettings({ supportHeardAsked: true, ...later });
  if (only.value && !answered) return void (shown.value = false);
  step.value = 'thanks';
}

/** The ✕ in the corner: Not now on the ask; Skip on the question; Close on the thanks. */
function dismiss() {
  if (step.value === 'ask') void answer('later');
  else if (step.value === 'heard') void heard(false).then(() => (shown.value = false));
  else shown.value = false;
}

function star() {
  openRepo();
  shown.value = false;
}

async function answer(a: 'later' | 'never' | 'community' | 'donate') {
  shown.value = false;
  if (a === 'community') void openCommunity();
  if (a === 'donate') void openDonate();
  await saveSettings(
    a === 'later' ? { supportLater: (settings.value?.supportLater ?? 0) + 1, supportLaterAt: Date.now() } : a === 'never' ? { supportOff: true, supportNever: true } : { supportOff: true },
  );
}

const title = computed(() =>
  step.value === 'ask' ? 'Enjoying DBCatz?' : step.value === 'heard' ? (only.value ? 'How did you hear about DBCatz?' : 'Thanks! One last thing: how did you hear about DBCatz?') : 'Thank you!',
);
</script>

<template>
  <Transition enter-from-class="translate-y-3 opacity-0" leave-to-class="translate-y-3 opacity-0" enter-active-class="transition duration-300" leave-active-class="transition duration-200">
    <aside v-if="shown" class="no-drag fixed right-5 z-40 w-[22rem] max-w-[calc(100vw-2.5rem)] rounded-box border border-base-300/70 bg-base-100 p-4 shadow-xl" :class="askOn ? 'bottom-[4.75rem]' : 'bottom-5'" role="status">
      <button class="btn btn-ghost btn-xs btn-square absolute top-2 right-2 opacity-60" :title="step === 'ask' ? 'Not now' : step === 'heard' ? 'Skip' : 'Close'" @click="dismiss">
        <svg class="size-3.5" viewBox="0 0 20 20" fill="currentColor"><path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" /></svg>
      </button>
      <div class="flex items-start gap-3 pr-5">
        <span class="grid size-11 shrink-0 place-items-center rounded-full bg-primary/12 text-[var(--primary-ink,var(--color-primary))]"><CatHeart class="size-7" /></span>
        <div class="space-y-1">
          <h3 class="text-sm font-semibold">{{ title }}</h3>
          <p v-if="step === 'ask'" class="text-xs leading-relaxed opacity-70">
            It is free, and you never have to donate. Joining the community so DBCatz feels alive is already valuable support.
          </p>
          <p v-else-if="step === 'heard'" class="text-xs leading-relaxed opacity-70">
            One click helps us know where to say hello next.
          </p>
          <p v-else-if="stars >= 4" class="text-xs leading-relaxed opacity-70">If DBCatz helps you, a star on GitHub helps other developers find it.</p>
          <p v-else class="text-xs leading-relaxed opacity-70">{{ stars ? 'Your rating helps us make DBCatz better.' : 'That helps us a lot.' }}</p>
        </div>
      </div>

      <template v-if="step === 'ask'">
        <div class="mt-3 pl-14">
          <RatingForm :key="formKey" compact @pick="rating = true" @done="rated" @cancel="unrate" />
        </div>
        <div v-if="!rating" class="mt-3 flex gap-1.5 pl-14">
          <button class="btn btn-primary btn-sm" @click="answer('community')">Join the community</button>
          <button class="btn btn-sm" @click="answer('donate')">Support us</button>
        </div>
        <div v-if="!rating" class="mt-2 flex justify-end gap-3 pl-14 text-xs">
          <button class="link link-hover opacity-60" @click="answer('later')">Not now</button>
          <button class="link link-hover opacity-60" @click="answer('never')">Don't show again</button>
        </div>
      </template>

      <div v-else-if="step === 'heard'" class="mt-3 pl-14">
        <HeardFrom compact @done="heard" />
      </div>

      <div v-else class="mt-3 flex justify-end gap-1.5 pl-14">
        <button v-if="stars >= 4" class="btn btn-primary btn-sm gap-1.5" @click="star"><StarIcon fill="currentColor" />Star DBCatz on GitHub</button>
        <button class="btn btn-sm" :class="{ 'btn-ghost': stars >= 4 }" @click="shown = false">Close</button>
      </div>
    </aside>
  </Transition>
</template>
