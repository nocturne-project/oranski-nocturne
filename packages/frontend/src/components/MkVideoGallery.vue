<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- みつけるの「動画」タブの一覧(音声を含む)。見た目はイラストの一覧に合わせ、押すとメディアプレイヤーで再生する -->
<template>
<div>
	<div v-if="items.length === 0 && !fetching" :class="$style.empty">
		<i class="ti ti-movie-off" :class="$style.emptyIcon"></i>
		<div>{{ i18n.ts.noNotes }}</div>
	</div>
	<div v-else :class="$style.grid">
		<div
			v-for="item in items"
			:key="item.file.id"
			:class="$style.item"
			data-video-tile
			@contextmenu.prevent="onContextMenu($event, item)"
			@touchstart.passive="onTouchStart($event, item)"
			@touchend="onTouchEnd"
			@touchmove.passive="onTouchMove"
			@touchcancel="cancelLongPress"
		>
			<button type="button" class="_button" :class="$style.play" :title="item.file.name" @click="onClick($event, item)">
				<img v-if="item.file.thumbnailUrl && !(isHidden(item) && prefer.s.dataSaver.media)" :src="item.file.thumbnailUrl" alt="" :class="[$style.thumbnail, { [$style.blur]: isHidden(item) }]"/>
				<span v-else :class="$style.noThumbnail"></span>
				<span v-if="isHidden(item)" :class="$style.center">
					<i :class="item.file.isSensitive || item.note.cw != null ? 'ti ti-eye-exclamation' : 'ti ti-eye-off'"></i>
					<b>{{ item.file.isSensitive || item.note.cw != null ? i18n.ts.sensitive : i18n.ts.clickToShow }}</b>
				</span>
				<template v-else>
					<span :class="$style.center">
						<i :class="item.file.type.startsWith('audio') ? 'ti ti-music' : 'ti ti-player-play'"></i>
					</span>
					<span v-if="!item.file.thumbnailUrl" :class="$style.name">{{ item.file.name }}</span>
				</template>
			</button>
			<!-- 投稿者のプロフィールと、投稿を開くボタン。再生の操作とは分ける -->
			<MkA :to="userPage(item.note.user)" :class="[$style.corner, $style.author]" :title="`@${item.note.user.username}`" @contextmenu.stop @touchstart.stop @touchend.stop>
				<MkAvatar :class="$style.avatar" :user="item.note.user"/>
			</MkA>
			<MkA :to="`/notes/${item.note.id}`" :class="[$style.corner, $style.note]" :title="i18n.ts.openNote" :aria-label="i18n.ts.openNote" data-video-note @contextmenu.stop @touchstart.stop @touchend.stop>
				<span :class="$style.noteFace"><i class="ti ti-arrow-up-right"></i></span>
			</MkA>
		</div>
	</div>
	<div v-if="fetching" :class="$style.loading">
		<MkLoading/>
	</div>
	<div v-show="more" style="margin-top: 16px;">
		<MkButton :disabled="fetching || moreFetching" style="width: 100%;" @click="paginator.fetchOlder()">
			<template v-if="!fetching && !moreFetching">{{ i18n.ts.loadMore }}</template>
			<template v-else><MkLoading :em="true"/></template>
		</MkButton>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import * as Misskey from 'misskey-js';
import { userPage } from '@@/js/user.js';
import type { MenuItem } from '@/types/menu.js';
import type { IPaginator } from '@/utility/paginator.js';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import { useRouter } from '@/router.js';
import * as os from '@/os.js';
import { prefer } from '@/preferences.js';
import { iAmModerator } from '@/i.js';
import { getFileMenu } from '@/utility/get-file-menu.js';
import { playFileInMiniPlayer } from '@/utility/mini-player-file.js';
import { shouldHideFileByDefault, canRevealFile } from '@/utility/sensitive-file.js';

const props = defineProps<{
	paginator: IPaginator<Misskey.entities.Note>;
}>();

type Item = {
	note: Misskey.entities.Note;
	file: Misskey.entities.DriveFile;
};

const router = useRouter();
const fetching = computed(() => props.paginator.fetching.value);
const moreFetching = computed(() => props.paginator.fetchingOlder.value);
const more = computed(() => props.paginator.canFetchOlder.value);

const revealed = ref(new Set<string>());
const excluded = ref(new Set<string>());

// 投稿の動画・音声を 1 つずつ並べる(同じファイルは 1 回)
const items = computed<Item[]>(() => {
	const seen = new Set<string>(excluded.value);
	const list: Item[] = [];
	for (const note of props.paginator.items.value) {
		for (const file of note.files ?? []) {
			if (!file.type.startsWith('video') && !file.type.startsWith('audio')) continue;
			if (seen.has(file.id)) continue;
			seen.add(file.id);
			list.push({ note, file });
		}
	}
	return list;
});

// 注釈(CW)つきの投稿は、センシティブと同じく開いてから再生する
function isHidden(item: Item): boolean {
	if (revealed.value.has(item.file.id)) return false;
	return shouldHideFileByDefault(item.file) || item.note.cw != null;
}

let longPressTimer: number | null = null;
let longPressed = false;
let touchX = 0;
let touchY = 0;

async function onClick(ev: MouseEvent, item: Item) {
	// 長押しの直後の click だけを捨てる(キーボードの操作は detail が 0)
	if (longPressed && ev.detail !== 0) {
		longPressed = false;
		return;
	}
	if (isHidden(item)) {
		if (await canRevealFile(item.file)) revealed.value.add(item.file.id);
		return;
	}
	playFileInMiniPlayer(item.file, true);
}

async function exclude(item: Item) {
	const { canceled } = await os.confirm({ type: 'warning', text: i18n.ts.excludeVideoFromHighlightConfirm });
	if (canceled) return;
	await os.apiWithDialog('drive/files/toggle-illustration-highlight-exclusion', { fileId: item.file.id, excluded: true });
	excluded.value.add(item.file.id);
}

function showMenu(ev: MouseEvent | TouchEvent, item: Item) {
	const menu: MenuItem[] = [{
		text: i18n.ts.openNote,
		icon: 'ti ti-arrow-up-right',
		action: () => {
			router.push('/notes/:noteId/:initialTab?', { params: { noteId: item.note.id } });
		},
	}];
	// 注釈(CW)を開く前は、再生や保存の項目を出さない
	if (!(isHidden(item) && item.note.cw != null)) {
		menu.push(...getFileMenu(item.file, undefined, { revealed: !isHidden(item), note: item.note }));
	}

	if (iAmModerator) {
		menu.push({
			text: i18n.ts.excludeVideoFromHighlight,
			icon: 'ti ti-eye-off',
			danger: true,
			action: () => exclude(item),
		});
	}

	os.popupMenu(menu, (ev.target ?? undefined) as HTMLElement | undefined);
}

function cancelLongPress() {
	if (longPressTimer != null) {
		window.clearTimeout(longPressTimer);
		longPressTimer = null;
	}
}

// Android は長押しで contextmenu も出るので、メニューは 1 回だけにする
function onContextMenu(ev: MouseEvent, item: Item) {
	if (longPressed && ev.button !== 2) return;
	if (longPressTimer != null) longPressed = true;
	cancelLongPress();
	showMenu(ev, item);
}

// 指の小さな揺れでは長押しを取り消さない
function onTouchMove(ev: TouchEvent) {
	const t = ev.touches[0];
	if (Math.hypot(t.clientX - touchX, t.clientY - touchY) > 10) cancelLongPress();
}

function onTouchStart(ev: TouchEvent, item: Item) {
	longPressed = false;
	cancelLongPress();
	touchX = ev.touches[0].clientX;
	touchY = ev.touches[0].clientY;
	longPressTimer = window.setTimeout(() => {
		longPressed = true;
		showMenu(ev, item);
	}, 500);
}

function onTouchEnd(ev: TouchEvent) {
	cancelLongPress();
	// 長押しでメニューを出したあとは、押したことにしない
	if (longPressed && ev.cancelable) ev.preventDefault();
}

onMounted(() => {
	props.paginator.init();
});

onBeforeUnmount(cancelLongPress);
</script>

<style lang="scss" module>
.empty {
	text-align: center;
	padding: 64px 16px;
	opacity: 0.5;
}

.emptyIcon {
	font-size: 48px;
	display: block;
	margin-bottom: 16px;
}

.grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
	gap: 8px;

	@media (min-width: 500px) {
		grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
		gap: 12px;
	}
}

.item {
	position: relative;
	aspect-ratio: 1;
	overflow: hidden;
	border-radius: 8px;
	background: var(--MI_THEME-panel);
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.play {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
}

.thumbnail {
	width: 100%;
	height: 100%;
	object-fit: cover;
}

.blur {
	filter: blur(12px) brightness(0.9);
}

.noThumbnail {
	position: absolute;
	inset: 0;
	background: linear-gradient(135deg, var(--MI_THEME-accentedBg), var(--MI_THEME-panel));
}

.center {
	position: absolute;
	top: 50%;
	left: 50%;
	transform: translate(-50%, -50%);
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 6px;
	color: #fff;
	text-shadow: 0 2px 8px rgba(0, 0, 0, 0.8);
	pointer-events: none;

	> i {
		font-size: 22px;
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		border-radius: 100%;
		background: rgba(0, 0, 0, 0.55);
	}

	> b {
		font-size: 13px;
		white-space: nowrap;
	}
}

.name {
	position: absolute;
	top: 8px;
	left: 10px;
	right: 10px;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	font-size: 0.85em;
	text-align: left;
}

/* 押せる範囲は 44px 以上 */
.corner {
	position: absolute;
	bottom: 0;
	width: 48px;
	height: 48px;
	display: grid;
	place-items: center;
}

.author {
	left: 0;
}

.avatar {
	width: 32px;
	height: 32px;
	box-shadow: 0 0 0 2px var(--MI_THEME-panel);
	border-radius: 100%;
}

.note {
	right: 0;
}

.noteFace {
	width: 30px;
	height: 30px;
	display: grid;
	place-items: center;
	border-radius: 100%;
	color: #fff;
	background: rgba(0, 0, 0, 0.55);
}

.loading {
	text-align: center;
	padding: 32px;
}
</style>
