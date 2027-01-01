<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageScrollable">
	<header :class="$style.header">
		<button v-if="selecting" class="_button" :class="$style.headerButton" :aria-label="i18n.ts._driveTrash.cancelSelect" @click="stopSelecting"><i class="ti ti-x"></i></button>
		<MkA v-else :class="$style.headerButton" to="/my/drive" :aria-label="i18n.ts.goBack"><i class="ti ti-chevron-left"></i></MkA>
		<h1 :class="$style.title">{{ selecting ? i18n.tsx._driveTrash.selectedCount({ n: selected.size }) : i18n.ts._driveTrash.title }}</h1>
		<button v-if="selecting" class="_button" :class="$style.headerText" @click="selectAll">{{ i18n.ts._driveTrash.selectAll }}</button>
		<button v-else-if="items.length > 0" class="_button" :class="$style.headerText" @click="selecting = true">{{ i18n.ts._driveTrash.select }}</button>
		<span v-else :class="$style.headerText"></span>
	</header>

	<MkLoading v-if="fetching"/>
	<MkError v-else-if="error" @retry="retry"/>
	<div v-else-if="items.length === 0" :class="$style.empty">
		<i class="ti ti-trash" :class="$style.emptyIcon"></i>
		<strong>{{ i18n.ts._driveTrash.empty }}</strong>
		<span>{{ i18n.ts._driveTrash.emptyDescription }}</span>
	</div>
	<div v-else :class="$style.body">
		<p :class="$style.note">{{ i18n.ts._driveTrash.autoDeleteNote }}</p>
		<div :class="$style.grid">
			<button v-for="item in items" :key="item.id" class="_button" :class="[$style.tile, { [$style.selected]: selected.has(item.id) }]" :aria-pressed="selecting ? selected.has(item.id) : undefined" @click="onClick(item)">
				<span :class="$style.thumbnail">
					<img v-if="item.thumbnailUrl" :src="item.thumbnailUrl" alt="" :class="[$style.image, { [$style.blur]: item.isSensitive }]" draggable="false"/>
					<i v-else class="ti ti-file" :class="$style.fileIcon"></i>
					<span :class="[$style.badge, { [$style.soon]: driveTrashDaysLeft(item.expiresAt) <= 3 }]">{{ i18n.tsx._driveTrash.daysLeft({ n: driveTrashDaysLeft(item.expiresAt) }) }}</span>
					<span v-if="selecting" :class="$style.check"><i v-if="selected.has(item.id)" class="ti ti-check"></i></span>
				</span>
				<span :class="$style.name">{{ item.name }}</span>
			</button>
		</div>
		<MkButton v-if="hasMore" :class="$style.more" primary rounded @click="fetchMore">{{ i18n.ts.loadMore }}</MkButton>
	</div>

	<div v-if="selecting && items.length > 0" :class="$style.bar">
		<button class="_button" :class="[$style.action, $style.danger]" :disabled="selected.size === 0" @click="purgeSelected"><i class="ti ti-trash"></i>{{ i18n.ts._driveTrash.deletePermanently }}</button>
		<button class="_button" :class="[$style.action, $style.primary]" :disabled="selected.size === 0" @click="restoreSelected"><i class="ti ti-arrow-back-up"></i>{{ i18n.ts._driveTrash.restoreSelected }}</button>
	</div>
</div>
</template>

<script lang="ts" setup>
import { onActivated, onMounted, ref } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { driveTrashDaysLeft, purgeDriveTrash, restoreDriveTrash } from '@/utility/drive-trash.js';

const PAGE_SIZE = 30;

const router = useRouter();

const items = ref<Misskey.entities.DriveTrashListResponse>([]);
const fetching = ref(true);
const error = ref(false);
const hasMore = ref(false);
const selecting = ref(false);
const selected = ref(new Set<string>());

async function reload() {
	const limit = Math.min(Math.max(items.value.length, PAGE_SIZE), 100);
	try {
		const res = await misskeyApi('drive/trash/list', { limit });
		items.value = res;
		hasMore.value = res.length === limit;
		selected.value = new Set([...selected.value].filter(id => res.some(x => x.id === id)));
		error.value = false;
	} catch {
		error.value = true;
	}
	fetching.value = false;
}

function retry() {
	fetching.value = true;
	reload();
}

let loadingMore: Promise<void> | null = null;

// 連打や「すべて選択」と重なっても、同じ位置を二度読まない
function fetchMore(): Promise<void> {
	loadingMore ??= (async () => {
		const res = await misskeyApi('drive/trash/list', { limit: PAGE_SIZE, offset: items.value.length });
		items.value = [...items.value, ...res];
		hasMore.value = res.length === PAGE_SIZE;
	})().finally(() => {
		loadingMore = null;
	});
	return loadingMore;
}

function onClick(item: Misskey.entities.DriveTrashListResponse[number]) {
	if (!selecting.value) {
		router.push('/my/drive/trash/:fileId', { params: { fileId: item.id } });
		return;
	}
	const next = new Set(selected.value);
	if (!next.delete(item.id)) next.add(item.id);
	selected.value = next;
}

async function selectAll() {
	// まだ読み込んでいない分も選ぶ
	while (hasMore.value) await fetchMore();
	selected.value = new Set(items.value.map(x => x.id));
}

function stopSelecting() {
	selecting.value = false;
	selected.value = new Set();
}

async function restoreSelected() {
	// 途中で失敗しても、処理できた分が一覧に残らないように読み直す
	const restored = await restoreDriveTrash([...selected.value]).catch(async err => {
		await reload();
		throw err;
	});
	if (!restored) return;
	stopSelecting();
	await reload();
	router.push('/my/drive');
}

async function purgeSelected() {
	const purged = await purgeDriveTrash([...selected.value]).catch(async err => {
		await reload();
		throw err;
	});
	if (!purged) return;
	stopSelecting();
	await reload();
}

onMounted(reload);
onActivated(() => {
	if (!fetching.value) reload();
});

definePage(() => ({
	title: i18n.ts._driveTrash.title,
	icon: 'ti ti-trash',
	hideHeader: true,
}));
</script>

<style lang="scss" module>
.header {
	position: sticky;
	top: 0;
	z-index: 10;
	display: flex;
	align-items: center;
	gap: 8px;
	min-height: 52px;
	padding: 0 8px;
	background: color(from var(--MI_THEME-bg) srgb r g b / 0.85);
	-webkit-backdrop-filter: var(--MI-blur, blur(15px));
	backdrop-filter: var(--MI-blur, blur(15px));
	border-bottom: solid 0.5px var(--MI_THEME-divider);
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.headerButton {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 44px;
	height: 44px;
	font-size: 18px;
}

.title {
	flex: 1;
	margin: 0;
	font-size: 16px;
	text-align: center;
}

.headerText {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 44px;
	min-height: 44px;
	padding: 0 6px;
	color: var(--MI_THEME-accent);
	font-weight: bold;
	font-size: 14px;
}

.body {
	max-width: 960px;
	margin: 0 auto;
	padding: 0 12px 24px;
}

.note {
	margin: 12px 0;
	text-align: center;
	font-size: 12px;
	opacity: 0.7;
}

.grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
	gap: 8px;
}

@container (min-width: 600px) {
	.grid {
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 16px;
	}
}

.tile {
	display: flex;
	flex-direction: column;
	align-items: stretch;
	gap: 4px;
	min-width: 0;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.thumbnail {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	aspect-ratio: 1;
	overflow: hidden;
	box-sizing: border-box;
	border: solid 3px transparent;
	border-radius: 10px;
	background: var(--MI_THEME-panel);
}

.selected .thumbnail {
	border-color: var(--MI_THEME-accent);
}

.image {
	width: 100%;
	height: 100%;
	object-fit: cover;
	pointer-events: none;
}

.blur {
	filter: blur(16px);
}

.fileIcon {
	font-size: 32px;
	opacity: 0.6;
}

.badge {
	position: absolute;
	left: 4px;
	bottom: 4px;
	padding: 2px 8px;
	border-radius: 999px;
	background: rgba(20, 14, 28, 0.82);
	color: #fff;
	font-size: 11px;
	font-weight: bold;
}

.soon {
	background: #ffb86b;
	color: #2b1a08;
}

.check {
	position: absolute;
	top: 4px;
	right: 4px;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 24px;
	height: 24px;
	box-sizing: border-box;
	border: solid 2px #fff;
	border-radius: 50%;
	background: rgba(20, 14, 28, 0.35);
}

.selected .check {
	border-color: var(--MI_THEME-accent);
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
}

.name {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	text-align: center;
	font-size: 11px;
}

.more {
	margin: 16px auto;
}

.bar {
	position: sticky;
	bottom: 0;
	display: flex;
	justify-content: center;
	gap: 12px;
	padding: 12px;
	background: var(--MI_THEME-panel);
	border-top: solid 0.5px var(--MI_THEME-divider);
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.action {
	display: inline-flex;
	flex: 1;
	max-width: 220px;
	align-items: center;
	justify-content: center;
	gap: 6px;
	min-height: 48px;
	box-sizing: border-box;
	border-radius: 999px;
	font-weight: bold;

	&:disabled {
		opacity: 0.4;
	}
}

.danger {
	border: solid 1px var(--MI_THEME-error);
	color: var(--MI_THEME-error);
}

.primary {
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
}

.empty {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	padding: 96px 24px;
	text-align: center;
	font-size: 14px;
}

.emptyIcon {
	font-size: 48px;
	opacity: 0.4;
}
</style>
