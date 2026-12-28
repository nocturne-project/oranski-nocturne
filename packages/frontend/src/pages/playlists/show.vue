<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader>
	<div class="_spacer" style="--MI_SPACER-w: 700px;">
		<MkLoading v-if="playlist == null && !denied"/>
		<div v-else-if="playlist == null" :class="$style.denied" data-playlist-denied>
			<i class="ti ti-lock" :class="$style.deniedIcon"></i>
			<b>{{ i18n.ts._playlist.denied }}</b>
			<span>{{ i18n.ts._playlist.deniedDescription }}</span>
		</div>
		<div v-else class="_gaps">
			<div>
				<b :class="$style.name">{{ playlist.name }}</b>
				<div :class="$style.meta">
					<MkA :to="userPage(playlist.user)"><MkUserName :user="playlist.user"/></MkA>・{{ i18n.tsx._playlist.count({ n: playlist.items.length }) }}・{{ visibilityLabel(playlist.visibility) }}
				</div>
			</div>

			<div :class="$style.buttons">
				<MkButton primary rounded :disabled="available.length === 0" data-playlist-play @click="play(0)"><i class="ti ti-player-play"></i> {{ i18n.ts._playlist.playAll }}</MkButton>
				<MkButton rounded :disabled="available.length === 0" data-playlist-shuffle @click="play(0, true)"><i class="ti ti-arrows-shuffle"></i> {{ i18n.ts._miniPlayer.shuffle }}</MkButton>
				<MkButton rounded data-playlist-loop @click="cycleLoop"><i class="ti" :class="miniPlayer.loop === 'one' ? 'ti-repeat-once' : 'ti-repeat'"></i> {{ loopLabel }}</MkButton>
			</div>

			<div v-if="playlist.isOwner" class="_panel" :class="$style.share">
				<div>{{ i18n.ts._playlist.whoCanSee }}</div>
				<div :class="$style.visibilities" role="radiogroup">
					<button v-for="v in playlistVisibilities" :key="v" class="_button" :class="$style.radio" role="radio" :aria-checked="playlist.visibility === v" :data-playlist-visibility="v" @click="setVisibility(v)">
						<i class="ti" :class="playlist.visibility === v ? 'ti-circle-check-filled' : 'ti-circle'"></i> {{ visibilityLabel(v) }}
					</button>
				</div>
				<div :class="$style.url">{{ shareUrl }}</div>
				<MkButton primary rounded data-playlist-copy @click="copyToClipboard(shareUrl)"><i class="ti ti-copy"></i> {{ i18n.ts._playlist.copyLink }}</MkButton>
				<MkInfo :warn="playlist.visibility !== 'public'" data-playlist-notice>
					<b v-if="playlist.visibility !== 'public'">{{ i18n.ts._playlist.notPublicNotice }}</b>
					<div>{{ i18n.ts._playlist._who[playlist.visibility] }}</div>
				</MkInfo>
				<div :class="$style.meta">{{ i18n.ts._playlist.shareFootnote }}</div>
				<div :class="$style.buttons">
					<MkButton rounded data-playlist-rename @click="rename"><i class="ti ti-pencil"></i> {{ i18n.ts._playlist.rename }}</MkButton>
					<MkButton rounded danger data-playlist-delete @click="remove"><i class="ti ti-trash"></i> {{ i18n.ts.delete }}</MkButton>
				</div>
			</div>

			<div v-if="playlist.items.length === 0" :class="$style.meta">{{ i18n.ts._playlist.howToAdd }}</div>
			<div v-for="(item, i) in playlist.items" :key="item.id" class="_panel" :class="$style.item" data-playlist-item :data-available="item.available">
				<button class="_button" :class="[$style.main, { [$style.current]: item.id === currentItemId }]" :disabled="!item.available" @click="play(available.indexOf(item))">
					<i class="ti" :class="!item.available ? 'ti-ban' : item.file?.type.startsWith('video') ? 'ti-video' : 'ti-music'"></i>
					<span :class="$style.text">
						<template v-if="item.available">
							<span>{{ titleOf(item) }}</span>
							<span :class="$style.meta">{{ item.user?.name ?? item.user?.username }}</span>
						</template>
						<span v-else>{{ i18n.ts._playlist.unavailable }}</span>
					</span>
				</button>
				<MkA v-if="item.noteId" :class="$style.button" :to="`/notes/${item.noteId}`" :aria-label="i18n.ts.note"><i class="ti ti-external-link"></i></MkA>
				<button v-if="playlist.isOwner" class="_button" :class="$style.button" :aria-label="i18n.ts.menu" data-playlist-item-menu @click="itemMenu($event, i)"><i class="ti ti-dots"></i></button>
			</div>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import { url } from '@@/js/config.js';
import type { PlaylistDetail, PlaylistItem, PlaylistVisibility } from '@/utility/playlist.js';
import MkButton from '@/components/MkButton.vue';
import MkInfo from '@/components/MkInfo.vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { userPage } from '@@/js/user.js';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import { displayFileName, miniPlayer, currentTrack, cycleLoop, playInMiniPlayer } from '@/utility/mini-player.js';
import { playlistApi, playlistVisibilities, runPlaylistAction, visibilityLabel } from '@/utility/playlist.js';

const props = defineProps<{
	playlistId: string;
}>();

const router = useRouter();
const playlist = ref<PlaylistDetail | null>(null);
const denied = ref(false);

async function load() {
	try {
		playlist.value = await playlistApi<PlaylistDetail>('show', { playlistId: props.playlistId });
		denied.value = false;
	} catch {
		playlist.value = null;
		denied.value = true;
	}
}

watch(() => props.playlistId, load, { immediate: true });

const shareUrl = computed(() => `${url}/playlists/${props.playlistId}`);
const available = computed(() => playlist.value?.items.filter(x => x.available) ?? []);
const currentItemId = computed(() => currentTrack()?.playlistItemId);
const loopLabel = computed(() => miniPlayer.loop === 'one' ? i18n.ts._miniPlayer.loopOne : miniPlayer.loop === 'all' ? i18n.ts._miniPlayer.loopAll : i18n.ts._miniPlayer.loopOff);

function titleOf(item: PlaylistItem): string {
	return item.cw != null ? `CW: ${item.cw}` : displayFileName(item.file!.name);
}

// 利用者の操作の中で呼ぶ(iOS)。見られるかは曲ごとに確かめ直す
function play(index: number, shuffle = false) {
	const playlistId = props.playlistId;
	playInMiniPlayer(available.value.map(item => ({
		file: item.file!,
		title: titleOf(item),
		subtitle: item.user?.name ?? item.user?.username,
		noteId: item.noteId,
		playlistItemId: item.id,
		playlist: { id: playlistId, name: playlist.value!.name },
		verify: () => playlistApi<{ available: boolean }>('check-item', { playlistId, itemId: item.id }).then(r => r.available, err => (err as { code?: string }).code === 'RATE_LIMIT_EXCEEDED'),
	})), index, { shuffle });
}

async function act(action: () => Promise<unknown>) {
	await runPlaylistAction(action);
	await load();
}

function setVisibility(visibility: PlaylistVisibility) {
	act(() => playlistApi('update', { playlistId: props.playlistId, visibility }));
}

async function rename() {
	const { canceled, result } = await os.inputText({ title: i18n.ts._playlist.rename, default: playlist.value!.name, maxLength: 100 });
	if (canceled || result == null || result.trim() === '') return;
	await act(() => playlistApi('update', { playlistId: props.playlistId, name: result.trim() }));
}

async function remove() {
	const { canceled } = await os.confirm({ type: 'warning', text: i18n.tsx._playlist.deleteConfirm({ name: playlist.value!.name }) });
	if (canceled) return;
	if (await runPlaylistAction(() => playlistApi('delete', { playlistId: props.playlistId }))) router.push('/my/playlists' as any);
}

function move(index: number, delta: number) {
	const itemIds = playlist.value!.items.map(x => x.id);
	const [id] = itemIds.splice(index, 1);
	itemIds.splice(index + delta, 0, id);
	act(() => playlistApi('reorder', { playlistId: props.playlistId, itemIds }));
}

function itemMenu(ev: MouseEvent, index: number) {
	const item = playlist.value!.items[index];
	os.popupMenu([
		...(index > 0 ? [{ text: i18n.ts._playlist.moveUp, icon: 'ti ti-arrow-up', action: () => move(index, -1) }] : []),
		...(index < playlist.value!.items.length - 1 ? [{ text: i18n.ts._playlist.moveDown, icon: 'ti ti-arrow-down', action: () => move(index, 1) }] : []),
		{ text: i18n.ts._playlist.removeItem, icon: 'ti ti-x', danger: true, action: () => act(() => playlistApi('remove-item', { playlistId: props.playlistId, itemId: item.id })) },
	], (ev.currentTarget ?? undefined) as HTMLElement | undefined);
}

definePage(() => ({
	title: playlist.value?.name ?? i18n.ts._playlist.title,
	icon: 'ti ti-playlist',
}));
</script>

<style lang="scss" module>
.denied {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 12px;
	padding: 32px 0;
	text-align: center;
}

.deniedIcon {
	font-size: 40px;
}

.name {
	font-size: 1.2em;
	overflow-wrap: anywhere;
}

.meta {
	font-size: 0.85em;
	opacity: 0.7;
}

.buttons {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}

.share {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 10px;
	padding: 12px;
}

.visibilities {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
}

.radio {
	min-height: 44px;
	-webkit-user-select: none;
	user-select: none;
}

.url {
	max-width: 100%;
	font-size: 0.85em;
	overflow-wrap: anywhere;
}

.item {
	display: flex;
	align-items: center;
}

.main {
	flex: 1;
	min-width: 0;
	min-height: 56px;
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 8px 12px;
	text-align: left;
}

.current {
	color: var(--MI_THEME-accent);
	font-weight: bold;
}

.text {
	display: flex;
	flex-direction: column;
	min-width: 0;
	overflow-wrap: anywhere;
}

.button {
	flex: none;
	display: grid;
	place-items: center;
	width: 44px;
	height: 44px;
}
</style>
