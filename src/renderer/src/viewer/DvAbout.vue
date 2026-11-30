<script setup lang="ts">
import { REPO_URL } from '../support';
import { buildLabel, currentOS, words } from '@shared/platform';
import { computed, onMounted, ref } from 'vue';
import type { AboutInfo } from '@shared/types';
import { api, attempt, notify, reportOpen, update, updateOpen } from '../store';
import DvUninstallDialog from './DvUninstallDialog.vue';
import dbcatzLogo from '../assets/logos/dbcatz.png';
import devcatzLogo from '../assets/logos/devcatz.png';
import dialcatzLogo from '../assets/logos/dialcatz.png';
import docatzLogo from '../assets/logos/docatz.png';
import mcatzpLogo from '../assets/logos/mcatzp.svg';
import SupportCard from './SupportCard.vue';

/**
 * Settings → About (Catzoid family #62, the same page as DevCatz's AboutCard.vue; the app menu's About DBCatz opens
 * it): the app, its slogan and version, the Catzoid family, and links built from the shared site address
 * (Catzoid/shared.json `site`), so they follow dev.catzoid.tech → catzoid.com without a rebuild. GitHub points at the
 * current repo until the public one (#52). Also here, as in DialCatz: Check for Updates (#54), Report a bug / Send
 * feedback (#65) and Uninstall DBCatz (#55);
 * updates have their own tab (DvUpdates.vue), crash reports sit under General → Privacy, as in DialCatz.
 */
const SLOGAN = 'Curiosity won’t kill this cat.';
const REPO = REPO_URL;
const LICENCE = { name: 'GPL-3.0', url: 'https://www.gnu.org/licenses/gpl-3.0.html' };

const info = ref<AboutInfo | null>(null);
const uninstalling = ref(false);
onMounted(async () => {
  info.value = (await attempt(() => api.aboutInfo())) ?? null;
});


const arch = computed(() => buildLabel(currentOS, info.value?.arch ?? ''));
const host = computed(() => (info.value ? new URL(info.value.site).host : ''));
const links = computed(() => {
  const site = info.value?.site;
  if (!site) return [];
  const v = info.value!.version;
  return [
    { label: 'DBCatz website', url: `${site}/dbcatz` },
    { label: 'Docs', url: `${site}/docs` },
    { label: "What's new", url: `${REPO}/releases/tag/v${v}` },
    { label: 'Report an issue', url: `${REPO}/issues/new` },
    { label: 'GitHub', url: REPO },
    { label: 'Third-party licences', url: 'app:licenses' }, // the list shipped inside the app; also on <site>/legal/licences
  ];
});
// One row; each card opens the app's page on the shared site (<site>/devcatz …).
const FAMILY: { name: string; logo: string; what: string }[] = [
  { name: 'DevCatz', logo: devcatzLogo, what: 'local dev environment' },
  { name: 'DBCatz', logo: dbcatzLogo, what: 'database viewer' },
  { name: 'DialCatz', logo: dialcatzLogo, what: 'API client' },
  { name: 'DoCatz', logo: docatzLogo, what: 'container manager' },
];
/** Not one of the apps but the link between them, so it sits apart, under the four (<site>/mcatzp). */
const MCATZP = { name: 'MCatzP', logo: mcatzpLogo, what: 'One MCP server for the whole family: your AI assistant works with every Catzoid app you have, only as far as you allow.' };

function checkUpdates() {
  updateOpen.value = true;
  if (!['available', 'downloading', 'downloaded'].includes(update.value?.status ?? '')) void api.updateCheck();
}
function copyDetails() {
  const i = info.value;
  if (!i) return;
  void navigator.clipboard.writeText(`DBCatz ${i.version} (${arch.value})\n${words.os} ${i.macos}\nElectron ${i.electron} · Chromium ${i.chrome} · Node.js ${i.node}`);
  notify('success', 'Version details copied');
}
</script>

<template>
  <div class="card">
    <div class="card-body items-center gap-5 py-8 text-center">
      <img :src="dbcatzLogo" alt="" class="size-24 drop-shadow-md" draggable="false" />
      <div class="space-y-1.5">
        <h2 class="text-2xl font-semibold tracking-tight">DBCatz</h2>
        <p class="text-sm italic opacity-70">{{ SLOGAN }}</p>
        <p class="selectable text-sm opacity-60">
          Version {{ info?.version ?? '…' }}<template v-if="arch"> · {{ arch }}</template>
        </p>
      </div>
      <div class="flex flex-wrap justify-center gap-1.5">
        <button v-for="l in links" :key="l.label" class="btn btn-ghost btn-sm" @click="api.openUrl(l.url)">{{ l.label }}</button>
      </div>
      <div class="flex flex-wrap justify-center gap-2">
        <button class="btn btn-sm" @click="checkUpdates">
          <span v-if="update?.status === 'checking'" class="loading loading-spinner loading-xs" /><span v-else-if="update?.status === 'available' || update?.status === 'downloaded'" class="size-2 rounded-full bg-primary" />{{ ['available', 'downloading', 'downloaded'].includes(update?.status ?? '') ? 'Update available…' : 'Check for Updates' }}
        </button>
        <button class="btn btn-sm" @click="reportOpen = 'bug'">Report a bug</button>
        <button class="btn btn-sm" @click="reportOpen = 'idea'">Send feedback</button>
      </div>
      <p class="text-xs opacity-55">
        Free and open source under the
        <a class="link" @click="api.openUrl(LICENCE.url)">{{ LICENCE.name }}</a> licence.
      </p>
      <p class="text-xs opacity-55">
        ★ If DBCatz helps you, <a class="link" @click="api.openUrl(REPO)">star it on GitHub</a> and tell a friend — that is how other developers find it.
      </p>
    </div>
  </div>

  <SupportCard />

  <div class="card">
    <div class="card-body gap-3">
      <div class="flex items-center gap-2">
        <h2 class="font-semibold">Part of the Catzoid family</h2>
        <span class="flex-1" />
        <button v-if="info" class="btn btn-ghost btn-xs" @click="api.openUrl(info.site)">{{ host }}</button>
      </div>
      <ul class="grid grid-cols-4 gap-2">
        <li v-for="f in FAMILY" :key="f.name" class="min-w-0">
          <button
            class="flex h-full w-full items-center gap-2.5 rounded-box border border-base-300/60 bg-base-200/40 px-3 py-2 text-left transition-colors hover:border-primary/50 hover:bg-base-200 disabled:cursor-default"
            :disabled="!info"
            :title="info ? `${host}/${f.name.toLowerCase()}` : undefined"
            @click="info && api.openUrl(`${info.site}/${f.name.toLowerCase()}`)"
          >
            <img :src="f.logo" alt="" class="size-8 shrink-0" draggable="false" />
            <span class="min-w-0">
              <span class="block truncate text-sm font-medium leading-tight">{{ f.name }}</span>
              <span class="block text-[11px] leading-tight opacity-55">{{ f.what }}</span>
            </span>
          </button>
        </li>
      </ul>
      <div class="flex items-center gap-3 pt-1">
        <span class="label-caps shrink-0 opacity-60">Connects them all</span>
        <span class="h-px flex-1 bg-base-300/60" />
      </div>
      <button
        class="flex w-full items-center gap-3 rounded-box border border-base-300/60 bg-base-200/40 px-3 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-base-200 disabled:cursor-default"
        :disabled="!info"
        :title="info ? `${host}/mcatzp` : undefined"
        @click="info && api.openUrl(`${info.site}/mcatzp`)"
      >
        <img :src="MCATZP.logo" alt="" class="size-10 shrink-0" draggable="false" />
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-medium leading-tight">{{ MCATZP.name }}</span>
          <span class="block text-[11px] leading-snug opacity-55">{{ MCATZP.what }}</span>
        </span>
      </button>
      <p class="text-xs opacity-55">Links follow the Catzoid site address shared by the Catzoid apps ({{ host || '…' }}).</p>
    </div>
  </div>

  <div class="card">
    <div class="card-body gap-3">
      <div class="flex items-center gap-2">
        <h2 class="font-semibold">Details</h2>
        <span class="flex-1" />
        <button class="btn btn-ghost btn-xs" :disabled="!info" @click="copyDetails">Copy</button>
      </div>
      <dl v-if="info" class="selectable grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
        <dt class="opacity-60">{{ words.os }}</dt><dd class="font-mono text-xs leading-5">{{ info.macos }}</dd>
        <dt class="opacity-60">Electron</dt><dd class="font-mono text-xs leading-5">{{ info.electron }}</dd>
        <dt class="opacity-60">Chromium</dt><dd class="font-mono text-xs leading-5">{{ info.chrome }}</dd>
        <dt class="opacity-60">Node.js</dt><dd class="font-mono text-xs leading-5">{{ info.node }}</dd>
        <dt class="opacity-60">Data folder</dt><dd class="font-mono text-xs leading-5 break-all">{{ info.dataDir }}</dd>
      </dl>
    </div>
  </div>

  <div class="card border-error/25">
    <div class="card-body flex-row items-center gap-3">
      <div class="min-w-0 flex-1">
        <h2 class="font-semibold">Uninstall DBCatz</h2>
        <p class="text-xs opacity-60">Removes DBCatz, its saved connections and the secrets it keeps {{ words.inSecretStore }} from {{ words.thisComputer }}. Exports and backups stay.</p>
      </div>
      <button class="btn btn-sm btn-outline btn-error shrink-0" @click="uninstalling = true">Uninstall…</button>
    </div>
  </div>
  <DvUninstallDialog v-if="uninstalling" @close="uninstalling = false" />
</template>
