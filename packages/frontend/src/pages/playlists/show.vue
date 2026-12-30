<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :actions="headerActions">
	<div class="_spacer" style="--MI_SPACER-w: 700px;">
		<MkLoading v-if="playlist == null && !denied"/>
		<div v-else-if="playlist == null" :class="$style.denied" data-playlist-denied>
			<i class="ti ti-lock" :class="$style.deniedIcon"></i>
			<b>{{ i18n.ts._playlist.denied }}</b>
			<span>{{ i18n.ts._playlist.deniedDescription }}</span>
		</div>
		<div v-else class="_gaps">
			<div :class="$style.head">
				<MkPlaylistCover :class="$style.headCover" :images="headImages" icon="ti-playlist" :seed="playlist.id" data-playlist-head-cover/>
				<div :class="$style.headText">
					<b :class="$style.name"><Mfm :text="playlist.name" :plain="true" :author="playlist.user"/></b>
					<div :class="$style.meta">
						<MkA :to="userPage(playlist.user)"><MkUserName :user="playlist.user"/></MkA>・{{ i18n.tsx._playlist.count({ n: playlist.items.length }) }}・{{ visibilityLabel(playlist.visibility) }}
					</div>
				</div>
			</div>

			<div :class="$style.buttons">
				<MkButton primary rounded :disabled="available.length === 0" data-playlist-play @click="play(0)"><i class="ti ti-player-play"></i> {{ i18n.ts._playlist.playAll }}</MkButton>
				<MkButton rounded :disabled="available.length === 0" data-playlist-shuffle @click="play(0, true)"><i class="ti ti-arrows-shuffle"></i> {{ i18n.ts._miniPlayer.shuffle }}</MkButton>
				<MkButton rounded data-playlist-loop @click="cycleLoop"><i class="ti" :class="miniPlayer.loop === 'one' ? 'ti-repeat-once' : 'ti-repeat'"></i> {{ loopLabel }}</MkButton>
			</div>

			<!-- 曲が無いうちは、閲覧範囲の設定より先に追加のしかたを見せる -->
			<MkPlaylistHowTo v-if="playlist.isOwner && playlist.items.length === 0" prominent/>

			<!-- 閲覧範囲の設定は折りたたむ(今の範囲は閉じていても見える)。リンクのコピーは常に出す -->
			<div v-if="playlist.isOwner" class="_gaps_s">
				<MkFolder :canPage="false" data-playlist-share>
					<template #icon><i class="ti ti-eye"></i></template>
					<template #label>{{ i18n.ts._playlist.whoCanSee }}</template>
					<template #suffix>{{ visibilityLabel(playlist.visibility) }}</template>

					<div :class="$style.share">
						<div :class="$style.visibilities" role="radiogroup">
							<button v-for="v in playlistVisibilities" :key="v" class="_button" :class="$style.radio" role="radio" :aria-checked="playlist.visibility === v" :data-playlist-visibility="v" @click="setVisibility(v)">
								<i class="ti" :class="playlist.visibility === v ? 'ti-circle-check-filled' : 'ti-circle'"></i> {{ visibilityLabel(v) }}
							</button>
						</div>
						<div :class="$style.url">{{ shareUrl }}</div>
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
				</MkFolder>
				<div :class="$style.buttons">
					<MkButton primary rounded data-playlist-copy @click="copyToClipboard(shareUrl)"><i class="ti ti-copy"></i> {{ i18n.ts._playlist.copyLink }}</MkButton>
				</div>
			</div>

			<div v-for="(item, i) in playlist.items" :key="item.id" class="_panel" :class="$style.item" data-playlist-item :data-available="item.available">
				<button class="_button" :class="[$style.main, { [$style.current]: item.id === currentItemId }]" :disabled="!item.available" :aria-current="item.id === currentItemId ? 'true' : undefined" @click="play(available.indexOf(item))">
					<span :class="$style.thumb">
						<MkPlaylistCover :class="$style.thumbCover" :images="[thumbnailOf(item).url]" :icon="rowIcon(item)" :seed="item.id"/>
						<span v-if="item.id === currentItemId" :class="$style.nowPlaying" data-playlist-now>
							<span :class="[$style.bars, { [$style.barsMoving]: miniPlayer.playing }]"><span></span><span></span><span></span></span>
						</span>
						<i v-else-if="item.available" class="ti ti-player-play-filled" :class="$style.playBadge"></i>
					</span>
					<span :class="$style.text">
						<template v-if="item.available">
							<span data-playlist-item-title><Mfm :text="titleOf(item)" :plain="true" :author="item.user"/></span>
							<span :class="$style.meta" data-playlist-item-user><MkUserName v-if="item.user" :user="item.user" :nowrap="false"/></span>
						</template>
						<span v-else>{{ i18n.ts._playlist.unavailable }}</span>
					</span>
				</button>
				<MkA v-if="item.noteId" :class="$style.button" :to="`/notes/${item.noteId}`" :aria-label="i18n.ts.note"><i class="ti ti-external-link"></i></MkA>
				<button v-if="playlist.isOwner" class="_button" :class="$style.button" :aria-label="i18n.ts.menu" data-playlist-item-menu @click="itemMenu($event, i)"><i class="ti ti-dots"></i></button>
			</div>
			<MkPlaylistHowTo v-if="playlist.isOwner && playlist.items.length > 0"/>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, onActivated, onDeactivated, ref, watch } from 'vue';
import { url } from '@@/js/config.js';
import type { PlaylistDetail, PlaylistItem, PlaylistVisibility } from '@/utility/playlist.js';
import MkButton from '@/components/MkButton.vue';
import MkFolder from '@/components/MkFolder.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkPlaylistCover from '@/components/MkPlaylistCover.vue';
import MkPlaylistHowTo from '@/components/MkPlaylistHowTo.vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { userPage } from '@@/js/user.js';
import { useDocumentVisibility } from '@@/js/use-document-visibility.js';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import { displayFileName, miniPlayer, currentTrack, cycleLoop, playInMiniPlayer } from '@/utility/mini-player.js';
import { playlistApi, playlistVisibilities, runPlaylistAction, thumbnailOf, visibilityLabel } from '@/utility/playlist.js';

const props = defineProps<{
	playlistId: string;
}>();

const router = useRouter();
const playlist = ref<PlaylistDetail | null>(null);
const denied = ref(false);

let latestLoad = 0;

async function load() {
	const seq = ++latestLoad;
	try {
		const res = await playlistApi<PlaylistDetail>('show', { playlistId: props.playlistId });
		if (seq !== latestLoad) return;
		playlist.value = res;
		denied.value = false;
	} catch (err) {
		if (seq !== latestLoad) return;
		// 取り直しが通信などで失敗しても、出ている一覧は消さない。見られなくなったときだけ消す
		if (playlist.value == null || (err as { code?: string }).code === 'NO_SUCH_PLAYLIST') {
			playlist.value = null;
			denied.value = true;
		}
		throw err;
	}
}

/** 画面の操作なしで取り直すとき。失敗は知らせない */
function refresh() {
	load().catch(() => {});
}

watch(() => props.playlistId, refresh, { immediate: true });

// この画面は KeepAlive で残るので、開き直したときと、アプリに戻ってきたときに取り直す。
// 一覧を入れ替えるだけなので、スクロール位置と再生中のプレイヤーは変わらない
let active = true;
let activatedOnce = false;
const visibility = useDocumentVisibility();

onActivated(() => {
	active = true;
	if (activatedOnce) refresh(); // 最初の表示は上の watch が取る
	activatedOnce = true;
});

onDeactivated(() => {
	active = false;
});

watch(visibility, v => {
	if (v === 'visible' && active) refresh();
});

const shareUrl = computed(() => `${url}/playlists/${props.playlistId}`);
const available = computed(() => playlist.value?.items.filter(x => x.available) ?? []);
const currentItemId = computed(() => currentTrack()?.playlistItemId);
const loopLabel = computed(() => miniPlayer.loop === 'one' ? i18n.ts._miniPlayer.loopOne : miniPlayer.loop === 'all' ? i18n.ts._miniPlayer.loopAll : i18n.ts._miniPlayer.loopOff);

const headImages = computed(() => available.value.map(item => thumbnailOf(item).url));

function rowIcon(item: PlaylistItem): string {
	if (!item.available) return 'ti-ban';
	if (thumbnailOf(item).hidden) return 'ti-eye-exclamation';
	return item.file!.type.startsWith('video') ? 'ti-video' : 'ti-music';
}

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
		author: item.user ?? undefined,
		noteId: item.noteId,
		playlistItemId: item.id,
		playlist: { id: playlistId, name: playlist.value!.name, author: playlist.value!.user },
		verify: () => playlistApi<{ available: boolean }>('check-item', { playlistId, itemId: item.id }).then(r => r.available, err => (err as { code?: string }).code === 'RATE_LIMIT_EXCEEDED'),
	})), index, { shuffle });
}

async function act(action: () => Promise<unknown>) {
	await runPlaylistAction(action);
	refresh();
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

// メニューを開いている間に一覧を取り直すことがあるので、曲は番号でなく ID で探す
function move(itemId: string, delta: number) {
	const itemIds = playlist.value?.items.map(x => x.id) ?? [];
	const index = itemIds.indexOf(itemId);
	if (index < 0) return;
	const [id] = itemIds.splice(index, 1);
	itemIds.splice(index + delta, 0, id);
	act(() => playlistApi('reorder', { playlistId: props.playlistId, itemIds }));
}

function itemMenu(ev: MouseEvent, index: number) {
	const item = playlist.value!.items[index];
	os.popupMenu([
		...(item.available ? [{ text: i18n.ts._playlist.playFromHere, icon: 'ti ti-player-play', action: () => play(available.value.findIndex(x => x.id === item.id)) }] : []),
		...(index > 0 ? [{ text: i18n.ts._playlist.moveUp, icon: 'ti ti-arrow-up', action: () => move(item.id, -1) }] : []),
		...(index < playlist.value!.items.length - 1 ? [{ text: i18n.ts._playlist.moveDown, icon: 'ti ti-arrow-down', action: () => move(item.id, 1) }] : []),
		{ text: i18n.ts._playlist.removeItem, icon: 'ti ti-x', danger: true, action: () => act(() => playlistApi('remove-item', { playlistId: props.playlistId, itemId: item.id })) },
	], (ev.currentTarget ?? undefined) as HTMLElement | undefined);
}

const headerActions = computed(() => [{
	icon: 'ti ti-refresh',
	text: i18n.ts.reload,
	handler: () => { os.promiseDialog(load()); },
}]);

definePage(() => ({
	title: playlist.value?.name ?? i18n.ts._playlist.title,
	// 見出しの絵文字は userName の欄を使って画像にする(持ち主はローカルの利用者)
	userName: playlist.value != null ? { ...playlist.value.user, name: playlist.value.name } : null,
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

.head {
	display: flex;
	align-items: center;
	gap: 16px;
}

.headCover {
	width: clamp(96px, 32vw, 180px);
	border-radius: 10px;
	box-shadow: 0 4px 16px rgb(0 0 0 / 0.25);
}

.headText {
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 4px;
}

.name {
	font-size: 1.3em;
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
	min-height: 68px;
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 8px;
	text-align: left;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.current {
	color: var(--MI_THEME-accent);
	font-weight: bold;
}

.thumb {
	position: relative;
	flex: none;
	width: 52px;
}

.thumbCover {
	display: grid;
	width: 52px;
}

.playBadge {
	position: absolute;
	right: 3px;
	bottom: 3px;
	padding: 3px;
	border-radius: 999px;
	background: rgb(0 0 0 / 0.6);
	color: #fff;
	font-size: 10px;
}

.nowPlaying {
	position: absolute;
	inset: 0;
	display: grid;
	place-items: center;
	border-radius: 8px;
	background: rgb(0 0 0 / 0.75);
}

.bars {
	display: flex;
	align-items: flex-end;
	gap: 3px;
	height: 18px;

	> span {
		width: 4px;
		height: 60%;
		border-radius: 1px;
		background: #fff;

		&:nth-child(2) {
			height: 100%;
		}

		&:nth-child(3) {
			height: 45%;
		}
	}
}

.barsMoving > span {
	animation: playlistBar 0.9s ease-in-out infinite alternate;

	&:nth-child(2) {
		animation-delay: -0.3s;
	}

	&:nth-child(3) {
		animation-delay: -0.6s;
	}
}

@keyframes playlistBar {
	from { height: 25%; }
	to { height: 100%; }
}

@media (prefers-reduced-motion: reduce) {
	.barsMoving > span {
		animation: none;
	}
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
