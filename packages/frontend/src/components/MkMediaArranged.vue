<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- 投稿者が選んだ並べ方で添付を表示する。閲覧注意の扱いは各メディアの部品に任せる -->
<template>
<div :class="$style.root" :data-media-layout="layout">
	<!-- 主役を大きく / 短冊 / ばらまき / 縦につづける -->
	<div v-if="layout === 'hero' || layout === 'tanzaku' || layout === 'scatter' || layout === 'tate'" :class="[$style[layout], { [$style.scatterTwo]: layout === 'scatter' && visual.length === 2 }]" :style="layout === 'tanzaku' ? { gridTemplateColumns: `repeat(${shown.length}, 1fr)` } : undefined">
		<div v-for="(media, i) in shown" :key="media.id" :class="$style.tile">
			<XVideo v-if="media.type.startsWith('video')" :ref="(comp) => register(media.id, comp)" :class="$style.media" :video="media"/>
			<XImage v-else :ref="(comp) => register(media.id, comp)" :class="$style.media" :image="media" :raw="raw" :marker="`${markerId}:${media.id}`" :disableImageLink="true" @mediaClick="emit('open', media)"/>
			<button v-if="overflow > 0 && i === shown.length - 1" type="button" class="_button" :class="$style.overflow" data-media-overflow @click.stop="emit('gallery', media)">+{{ overflow }}</button>
		</div>
	</div>

	<!-- 横にめくる -->
	<div v-else-if="layout === 'swipe'" :class="$style.swipe">
		<div :class="$style.swipeFrame" @pointerdown.passive="onSwipeTouched" @touchstart.passive="onSwipeTouched" @wheel.passive="onSwipeTouched" @keydown="onSwipeTouched" @focusin="onSwipeTouched">
			<div ref="scroller" :class="$style.scroller" data-media-scroller @scroll.passive="onScroll">
				<div v-for="media in visual" :key="media.id" :class="$style.slide">
					<XVideo v-if="media.type.startsWith('video')" :ref="(comp) => register(media.id, comp)" :class="$style.media" :video="media"/>
					<XImage v-else :ref="(comp) => register(media.id, comp)" :class="$style.media" :image="media" :raw="raw" :marker="`${markerId}:${media.id}`" :disableImageLink="true" @mediaClick="emit('open', media)"/>
				</div>
			</div>
			<button v-if="index > 0" type="button" class="_button" :class="[$style.arrow, $style.arrowPrev]" :aria-label="i18n.ts._mediaLayout.previous" @click.stop="scrollToIndex(index - 1)"><span><i class="ti ti-chevron-left"></i></span></button>
			<button v-if="index < visual.length - 1" type="button" class="_button" :class="[$style.arrow, $style.arrowNext]" :aria-label="i18n.ts.next" @click.stop="scrollToIndex(index + 1)"><span><i class="ti ti-chevron-right"></i></span></button>
		</div>
		<div :class="$style.dots" aria-hidden="true">
			<span v-for="(media, i) in visual" :key="media.id" :class="[$style.dot, { [$style.dotActive]: i === index }]" :data-media-dot="i === index ? 'active' : ''"></span>
		</div>
	</div>

	<!-- 重ねる: 一番上を押すと次の 1 枚へ -->
	<div v-else-if="layout === 'stack'" :class="$style.stack">
		<div
			v-for="(media, i) in visual"
			:key="media.id"
			:class="[$style.card, $style[`card${Math.min(depth(i), 3)}`], { [$style.cardTop]: depth(i) === 0, [$style.cardBehind]: depth(i) > 3 }]"
			:data-media-card="depth(i)"
			:inert="depth(i) !== 0"
			@click.capture="onCardClick($event, media)"
		>
			<XVideo v-if="media.type.startsWith('video')" :ref="(comp) => register(media.id, comp)" :class="$style.media" :video="media"/>
			<XImage v-else :ref="(comp) => register(media.id, comp)" :class="$style.media" :image="media" :raw="raw" :marker="`${markerId}:${media.id}`" :disableImageLink="true" :alwaysShowCorners="true"/>
		</div>
		<button type="button" class="_button" :class="$style.flip" data-media-flip @click.stop="flip"><span>{{ i18n.tsx._mediaLayout.tapToFlip({ n: visual.length }) }}</span></button>
		<button type="button" class="_button" :class="$style.enlarge" :aria-label="i18n.ts._mediaLayout.enlarge" @click.stop="emit('gallery', visual[top])"><span><i class="ti ti-arrows-maximize"></i></span></button>
	</div>

	<!-- 見くらべ: 線を左右に動かす -->
	<template v-else-if="layout === 'compare'">
		<div :class="$style.compare" :style="{ '--pos': `${pos}%` }">
			<template v-for="(media, i) in visual" :key="media.id">
				<img v-if="!compareHidden" :class="[$style.compareImage, { [$style.compareFront]: i === 0 }]" :src="compareUrl(media)" :alt="media.comment || media.name" :data-marker="`${markerId}:${media.id}`" draggable="false"/>
			</template>
			<button v-if="compareHidden" type="button" class="_button" :class="$style.compareHidden" data-media-compare-reveal @click.stop="revealCompare">
				<b><i class="ti ti-eye-exclamation"></i> {{ visual.some(x => x.isSensitive) ? i18n.ts.sensitive : i18n.ts.image }}</b>
				<span>{{ i18n.ts.clickToShow }}</span>
			</button>
			<template v-else>
				<div :class="$style.compareLine"><span><i class="ti ti-arrows-horizontal"></i></span></div>
				<input v-model.number="pos" type="range" min="0" max="100" step="1" :class="$style.compareRange" :aria-label="i18n.ts._mediaLayout.compare" data-media-compare-range @click.stop @touchstart.stop @touchmove.stop/>
				<button type="button" class="_button" :class="$style.hideAgain" :aria-label="i18n.ts.hide" data-media-compare-hide @click.stop="compareHidden = true"><span><i class="ti ti-eye-off"></i></span></button>
				<span :class="[$style.compareLabel, $style.compareLabelLeft]">{{ i18n.tsx._mediaLayout.nthImage({ n: 1 }) }}</span>
				<span :class="[$style.compareLabel, $style.compareLabelRight]">{{ i18n.tsx._mediaLayout.nthImage({ n: 2 }) }}</span>
				<button type="button" class="_button" :class="$style.enlarge" :aria-label="i18n.ts._mediaLayout.enlarge" @click.stop="emit('gallery', visual[0])"><span><i class="ti ti-arrows-maximize"></i></span></button>
			</template>
		</div>
	</template>

	<!-- 大きな表紙 -->
	<div v-else-if="layout === 'cover'" :class="$style.cover">
		<XImage v-for="media in visual" :key="media.id" :ref="(comp) => register(media.id, comp)" :class="$style.media" :image="media" :raw="raw" :marker="`${markerId}:${media.id}`" :disableImageLink="true" @mediaClick="emit('open', media)"/>
	</div>

	<!-- 曲の一覧(表紙の下にも出す) -->
	<div v-if="layout === 'playlist' || layout === 'cover'" :class="$style.playlist">
		<button type="button" class="_button" :class="$style.playAll" data-media-play-all @click.stop="playAll">
			<span :class="$style.playIcon"><i class="ti ti-player-play"></i></span>
			<span>{{ i18n.tsx._mediaLayout.tracks({ n: audios.length }) }}</span>
		</button>
		<ol :class="$style.tracks">
			<li v-for="(media, i) in audios" :key="media.id" :class="$style.trackRow">
				<button type="button" class="_button" :class="$style.track" data-media-track @click.stop="playTrack(i)" @contextmenu.stop="onTrackMenu($event, media)">
					<span :class="$style.trackNumber">{{ i + 1 }}</span>
					<span v-if="isTrackHidden(media)" :class="$style.trackName"><i class="ti ti-eye-exclamation"></i> {{ media.isSensitive ? i18n.ts.sensitive : i18n.ts.audio }} ({{ i18n.ts.clickToShow }})</span>
					<span v-else :class="$style.trackName">{{ media.name }}</span>
				</button>
				<button v-if="!isTrackHidden(media)" type="button" class="_button" :class="$style.trackMenu" :aria-label="i18n.ts.menu" data-media-track-menu @click.stop="showTrackMenu($event, media)"><i class="ti ti-dots"></i></button>
			</li>
		</ol>
	</div>
	<!-- 画像・動画と一緒の音声は下にまとめる -->
	<template v-else>
		<XAudio v-for="media in audios" :key="media.id" :class="$style.audio" :audio="media"/>
	</template>
</div>
</template>

<script lang="ts" setup>
import { computed, reactive, ref, useTemplateRef, watch } from 'vue';
import * as Misskey from 'misskey-js';
import type { MediaComponentExposes } from '@/types/media-component.js';
import type { MediaLayout } from '@/utility/media-layout.js';
import XAudio from '@/components/MkMediaAudio.vue';
import XImage from '@/components/MkMediaImage.vue';
import XVideo from '@/components/MkMediaVideo.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import { getStaticImageUrl } from '@/utility/media-proxy.js';
import { getFileMenu } from '@/utility/get-file-menu.js';
import { playInMiniPlayer } from '@/utility/mini-player.js';
import { shouldHideFileByDefault, canRevealFile } from '@/utility/sensitive-file.js';

const props = defineProps<{
	files: Misskey.entities.DriveFile[]; // 表示できる添付だけ
	layout: MediaLayout;
	markerId: string;
	raw?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'open', file: Misskey.entities.DriveFile): void;
	(ev: 'gallery', file: Misskey.entities.DriveFile): void;
	(ev: 'register', id: string, comp: MediaComponentExposes | null): void;
}>();

const visual = computed(() => props.files.filter(file => !file.type.startsWith('audio')));
const audios = computed(() => props.files.filter(file => file.type.startsWith('audio')));

// 4 枚を超える分は「+N」にまとめる(横にめくる・重ねるは全部出す)
const shown = computed(() => visual.value.slice(0, 4));
const overflow = computed(() => visual.value.length - shown.value.length);

const components = new Map<string, MediaComponentExposes | null>();

function register(id: string, comp: unknown) {
	components.set(id, comp as MediaComponentExposes | null);
	emit('register', id, comp as MediaComponentExposes | null);
}

//#region 横にめくる
const scroller = useTemplateRef('scroller');
const index = ref(0);

function slideStep(): number {
	const slides = scroller.value?.children;
	if (slides == null || slides.length < 2) return 0;
	return (slides[1] as HTMLElement).offsetLeft - (slides[0] as HTMLElement).offsetLeft;
}

// WebKit は表示した直後や幅が変わったときに、勝手に 2 枚目以降へ合わせることがある。
// 利用者が触るまでは動いても戻し、幅が変わったら見ていた 1 枚(最初は 1 枚目)へ戻す
let scrollerWidth = 0;
let touched = false;

function onSwipeTouched() {
	touched = true;
}

watch(scroller, (el, _, onCleanup) => {
	scrollerWidth = 0;
	if (el == null) return;
	const observer = new ResizeObserver(() => {
		// 畳まれた途中などの極端に狭い幅では、戻すことも覚えることもしない
		scrollerWidth = el.clientWidth >= 100 ? el.clientWidth : 0;
		if (scrollerWidth > 0) el.scrollLeft = slideStep() * index.value;
	});
	observer.observe(el);
	onCleanup(() => observer.disconnect());
});

function onScroll() {
	const el = scroller.value;
	const step = slideStep();
	if (el == null || step <= 0 || scrollerWidth === 0 || el.clientWidth !== scrollerWidth) return;
	if (!touched) {
		if (el.scrollLeft > 0) el.scrollLeft = 0;
		return;
	}
	// 最後の 1 枚は左端まで来ないので、右端に着いたら最後とする
	const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
	index.value = atEnd ? visual.value.length - 1 : Math.round(el.scrollLeft / step);
}

function scrollToIndex(i: number) {
	scroller.value?.scrollTo({ left: slideStep() * i, behavior: prefer.s.animation ? 'smooth' : 'auto' });
}
//#endregion

//#region 重ねる
const top = ref(0);

function depth(i: number): number {
	const n = visual.value.length;
	return (i - top.value + n) % n;
}

function flip() {
	top.value = (top.value + 1) % visual.value.length;
}

function onCardClick(ev: MouseEvent, media: Misskey.entities.DriveFile) {
	// 隠れている画像の表示と、隅のボタンはそのまま働かせる。動画は押すと再生
	const target = ev.target as HTMLElement;
	if (target.closest('button') != null || media.type.startsWith('video')) return;
	if (target.closest('[data-marker], canvas, img') == null) return;
	const comp = components.get(media.id);
	if (comp != null && !comp.isRevealed()) return;
	ev.stopPropagation();
	flip();
}
//#endregion

//#region 見くらべ
const pos = ref(50);
const compareHidden = ref(false);
watch(() => visual.value.map(file => `${file.id}:${file.isSensitive}`).join(), () => {
	compareHidden.value = visual.value.some(file => shouldHideFileByDefault(file));
	if (props.layout !== 'compare') return;
	for (const file of visual.value) {
		emit('register', file.id, { isRevealed: () => !compareHidden.value });
	}
}, { immediate: true });

async function revealCompare() {
	for (const file of visual.value) {
		if (!(await canRevealFile(file))) return;
		if (file.isSensitive) break; // 確認は 1 回でまとめて開く
	}
	compareHidden.value = false;
}

function compareUrl(file: Misskey.entities.DriveFile): string {
	if (props.raw || prefer.s.loadRawImages) return file.url;
	return prefer.s.disableShowingAnimatedImages ? getStaticImageUrl(file.url) : file.thumbnailUrl!;
}
//#endregion

//#region 曲の一覧
// メニューや確認で切り替えた分。無ければ利用者の設定どおり
const trackHidden = reactive(new Map<string, boolean>());

function isTrackHidden(file: Misskey.entities.DriveFile): boolean {
	return trackHidden.get(file.id) ?? shouldHideFileByDefault(file);
}

function play(i: number) {
	// 隠れたままの曲は連続再生の列に入れない
	const file = audios.value[i];
	const queue = audios.value.filter(x => !isTrackHidden(x));
	playInMiniPlayer(queue.map(x => ({ file: x, revealed: true })), queue.indexOf(file));
}

async function playTrack(i: number) {
	const file = audios.value[i];
	if (isTrackHidden(file)) {
		if (!(await canRevealFile(file))) return;
		trackHidden.set(file.id, false);
	}
	play(i);
}

async function playAll() {
	const hidden = audios.value.filter(x => isTrackHidden(x));
	if (hidden.length > 0) {
		// 確認は 1 回でまとめる
		if (!(await canRevealFile(hidden.find(x => x.isSensitive) ?? hidden[0]))) return;
		for (const file of hidden) trackHidden.set(file.id, false);
	}
	play(0);
}

function trackMenu(file: Misskey.entities.DriveFile) {
	return getFileMenu(file, (hide) => { trackHidden.set(file.id, hide); }, { revealed: true });
}

function onTrackMenu(ev: PointerEvent, file: Misskey.entities.DriveFile) {
	if (isTrackHidden(file)) return;
	os.contextMenu(trackMenu(file), ev);
}

function showTrackMenu(ev: PointerEvent, file: Misskey.entities.DriveFile) {
	os.popupMenu(trackMenu(file), (ev.currentTarget ?? ev.target ?? undefined) as HTMLElement | undefined);
}
//#endregion
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	gap: 6px;
	width: 100%;
}

.tile {
	position: relative;
	min-width: 0;
	min-height: 0;
}

.media {
	width: 100%;
	height: 100%;
	overflow: hidden;
	border-radius: 8px;
}

// 並べ方を選んだときは、枠いっぱいに切り抜く(拡大表示では全体が見える)
.tile img, .tile canvas, .slide img, .slide canvas, .card img, .card canvas, .cover img, .cover canvas {
	object-fit: cover !important;
}

.overflow {
	position: absolute;
	inset: 0;
	z-index: 2;
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: 8px;
	background: rgba(0, 0, 0, 0.55);
	color: #fff;
	font-size: 1.6em;
	font-weight: bold;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.hero {
	display: grid;
	grid-template-columns: repeat(6, 1fr);
	gap: 4px;

	> .tile {
		grid-column: span 2;
		aspect-ratio: 4 / 3;
	}

	> .tile:first-child {
		grid-column: 1 / -1;
		aspect-ratio: 16 / 10;
	}

	> .tile:nth-child(2):last-child {
		grid-column: 1 / -1;
		aspect-ratio: 3 / 1;
	}

	> .tile:nth-child(2):nth-last-child(2),
	> .tile:nth-child(3):last-child {
		grid-column: span 3;
		aspect-ratio: 16 / 9;
	}
}

.tanzaku {
	display: grid;
	gap: 4px;
	height: min(340px, 82cqw);
}

.scatter {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 4px;
	padding: 10px 6px 14px;

	> .tile {
		padding: 5px 5px 16px;
		aspect-ratio: 1 / 1;
		background: #f4ede6;
		box-shadow: 0 3px 10px rgba(0, 0, 0, 0.35);
		rotate: -7deg;
	}

	> .tile:nth-child(2) {
		rotate: 6deg;
		translate: 0 14px;
	}

	> .tile:nth-child(3) {
		rotate: 5deg;
	}

	> .tile:nth-child(4) {
		rotate: -5deg;
		translate: 0 12px;
	}

	.media, .overflow {
		border-radius: 2px;
	}

	// height: 100% だと iOS の WebKit は台紙の余白を引かず下にはみ出すので、内側の四辺に固定する
	> .tile > .media {
		position: absolute;
		width: auto;
		height: auto;
	}

	> .tile > .media,
	.overflow {
		inset: 5px 5px 16px;
	}
}

.scatterTwo {
	padding-bottom: 26px;
}

.tate {
	display: flex;
	flex-direction: column;
	gap: 4px;

	> .tile {
		aspect-ratio: 5 / 2;
	}
}

.swipeFrame {
	position: relative;
}

.scroller {
	display: flex;
	gap: 6px;
	overflow-x: auto;
	overflow-y: hidden;
	scroll-snap-type: x mandatory;
	overscroll-behavior-x: contain;
	scrollbar-width: none;
	border-radius: 8px;

	&::-webkit-scrollbar {
		display: none;
	}
}

.slide {
	flex: 0 0 86%;
	height: min(320px, 72cqw);
	scroll-snap-align: start;
}

.arrow {
	display: none;
	position: absolute;
	top: calc(50% - 22px);
	width: 44px;
	height: 44px;
	align-items: center;
	justify-content: center;
	user-select: none;
	-webkit-user-select: none;

	> span {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 100%;
		background: rgba(20, 16, 26, 0.78);
		color: #fff;
	}
}

.arrowPrev {
	left: 4px;
}

.arrowNext {
	right: 4px;
}

// 指でめくれない端末(マウス)だけ矢印を出す
@media (hover: hover) and (pointer: fine) {
	.arrow {
		display: flex;
	}
}

.dots {
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	gap: 6px;
	padding-top: 6px;
}

.dot {
	width: 7px;
	height: 7px;
	border-radius: 100%;
	background: color-mix(in srgb, var(--MI_THEME-fg) 35%, transparent);
}

.dotActive {
	background: var(--MI_THEME-accent);
}

.stack {
	position: relative;
	height: min(300px, 76cqw);
	isolation: isolate;
	overflow: clip;
}

.card {
	position: absolute;
	top: 14px;
	left: 12%;
	width: 76%;
	height: calc(100% - 62px);
	box-sizing: border-box;
	border: solid 4px #f4ede6;
	border-radius: 10px;
	background: #f4ede6;
	box-shadow: 0 3px 10px rgba(0, 0, 0, 0.35);
	transition: rotate 0.2s ease;

	.media {
		border-radius: 6px;
	}
}

.cardTop {
	cursor: pointer;
}

.card0 { rotate: 0deg; z-index: 4; }
.card1 { rotate: 4deg; z-index: 3; }
.card2 { rotate: -7deg; z-index: 2; }
.card3 { rotate: 9deg; z-index: 1; }

.cardBehind {
	visibility: hidden;
}

.flip,
.enlarge {
	position: absolute;
	z-index: 5;
	bottom: 0;
	min-width: 44px;
	height: 44px;
	display: flex;
	align-items: center;
	justify-content: center;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;

	> span {
		padding: 4px 10px;
		border-radius: 999px;
		background: rgba(20, 16, 26, 0.78);
		color: #fff;
		font-size: 12px;
		text-align: center;
	}
}

.flip {
	left: 0;
}

.enlarge {
	right: 0;
}

.compare {
	position: relative;
	aspect-ratio: 4 / 3;
	max-height: 420px;
	width: 100%;
	overflow: hidden;
	border-radius: 8px;
	background: #000;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;

	> .enlarge {
		bottom: auto;
		top: 0;
		right: 0;
	}
}

.compareImage {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
	pointer-events: none;
}

.compareFront {
	z-index: 1;
	clip-path: inset(0 calc(100% - var(--pos)) 0 0);
}

.compareLine {
	position: absolute;
	z-index: 2;
	top: 0;
	bottom: 0;
	left: var(--pos);
	width: 2px;
	margin-left: -1px;
	background: #fff;
	pointer-events: none;

	> span {
		position: absolute;
		top: 50%;
		left: 50%;
		translate: -50% -50%;
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 100%;
		background: #fff;
		color: #222;
	}
}

.compareRange {
	position: absolute;
	z-index: 3;
	inset: 0;
	width: 100%;
	height: 100%;
	margin: 0;
	opacity: 0;
	cursor: ew-resize;
	// 縦のスクロールは止めない
	touch-action: pan-y;
}

.compareLabel {
	position: absolute;
	z-index: 2;
	bottom: 8px;
	padding: 2px 8px;
	border-radius: 999px;
	background: rgba(20, 16, 26, 0.78);
	color: #fff;
	font-size: 12px;
	pointer-events: none;
}

.compareLabelLeft {
	left: 8px;
}

.compareLabelRight {
	right: 8px;
}

.compareHidden {
	position: absolute;
	inset: 0;
	width: 100%;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	color: #fff;
	background: #000;
	font-size: 0.8em;
}

.cover {
	aspect-ratio: 1 / 1;
	max-height: 360px;
	width: 100%;
}

.playlist {
	border: solid 0.5px var(--MI_THEME-divider);
	border-radius: 8px;
	background: var(--MI_THEME-panel);
	overflow: clip;
}

.playAll,
.track {
	display: flex;
	align-items: center;
	gap: 10px;
	width: 100%;
	min-height: 44px;
	padding: 4px 12px;
	text-align: left;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.playIcon {
	display: grid;
	place-items: center;
	width: 34px;
	height: 34px;
	border-radius: 100%;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
}

.tracks {
	margin: 0;
	padding: 0;
	list-style: none;

	> li {
		border-top: solid 0.5px var(--MI_THEME-divider);
	}
}

.trackRow {
	display: flex;
	align-items: center;

	> .track {
		flex: 1;
		min-width: 0;
	}
}

.trackMenu {
	flex-shrink: 0;
	width: 44px;
	height: 44px;
	text-align: center;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.hideAgain {
	position: absolute;
	z-index: 5;
	top: 0;
	left: 0;
	width: 44px;
	height: 44px;
	display: flex;
	align-items: center;
	justify-content: center;

	> span {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 100%;
		background: rgba(20, 16, 26, 0.78);
		color: #fff;
	}
}

.trackNumber {
	width: 1.5em;
	opacity: 0.7;
	text-align: center;
}

.trackName {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}
</style>
