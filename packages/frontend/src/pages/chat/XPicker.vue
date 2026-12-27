<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<div :class="$style.tabs">
		<button v-for="t in (['emoji', 'stamp'] as const)" :key="t" class="_button" :class="[$style.tab, { [$style.active]: mode === t }]" @click="mode = t">{{ t === 'emoji' ? '絵文字' : 'スタンプ' }}</button>
	</div>
	<input v-model="query" :class="$style.search" type="search" :placeholder="mode === 'emoji' ? '絵文字を検索' : 'スタンプを検索'">
	<div ref="scrollEl" :class="$style.scroll">
		<section v-for="s in sections" :key="s.key" :data-section="s.key">
			<button v-if="s.foldable" class="_button" :class="$style.header" @click="toggle(s.key)">{{ s.title }} <i :class="opened.has(s.key) ? 'ti ti-chevron-down' : 'ti ti-chevron-right'"></i></button>
			<div v-else :class="$style.header">{{ s.title }}</div>
			<div v-if="!s.foldable || opened.has(s.key)" :class="[$style.grid, { [$style.stampGrid]: mode === 'stamp' }]">
				<button v-for="e in s.emojis" :key="e" class="_button" :class="$style.item" :title="e" @click="choose(e)">
					<MkCustomEmoji v-if="e.startsWith(':')" :name="e.slice(1, -1)" :normal="true" :class="$style.custom"/>
					<MkEmoji v-else :emoji="e" :class="$style.unicode"/>
					<span v-if="mode === 'stamp'" :class="$style.caption">{{ e.slice(1, -1) }}</span>
				</button>
			</div>
		</section>
	</div>
	<div :class="$style.bar">
		<button v-for="s in sections" :key="s.key" class="_button" :class="$style.barItem" :title="s.title" @click="jump(s.key)">
			<i v-if="s.key === 'recent'" class="ti ti-clock"></i>
			<i v-else-if="s.key.startsWith('palette')" class="ti ti-pin"></i>
			<i v-else-if="s.key.startsWith('std')" class="ti ti-mood-smile"></i>
			<MkCustomEmoji v-else-if="s.emojis[0]" :name="s.emojis[0].slice(1, -1)" :normal="true" :class="$style.barEmoji"/>
		</button>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { emojiCharByCategory, unicodeEmojiCategories } from '@@/js/emojilist.js';
import { customEmojiCategories, customEmojis, customEmojisMap } from '@/custom-emojis.js';
import { prefer } from '@/preferences.js';
import { store } from '@/store.js';
import { miLocalStorage } from '@/local-storage.js';

const emit = defineEmits<{
	(ev: 'emoji', v: string): void;
	(ev: 'stamp', v: string): void;
}>();

// 前に選んだタブ(絵文字/スタンプ)で開く
const mode = ref<'emoji' | 'stamp'>(miLocalStorage.getItem('chatPickerTab') === 'stamp' ? 'stamp' : 'emoji');
watch(mode, v => miLocalStorage.setItem('chatPickerTab', v));
const query = ref('');
const opened = ref(new Set<string>());
const scrollEl = useTemplateRef('scrollEl');
const recentStamps = ref<string[]>(JSON.parse(miLocalStorage.getItem('chatRecentStamps') ?? '[]'));

const exists = (e: string) => !e.startsWith(':') || customEmojisMap.has(e.slice(1, -1));

// 順番: 最近使った → 自分のパレット → カスタム絵文字のカテゴリ → 標準(絵文字のみ)
const sections = computed(() => {
	const stamp = mode.value === 'stamp';
	const q = query.value.trim().toLowerCase();
	if (q) {
		const hits = customEmojis.value.filter(e => e.name.includes(q) || e.aliases.some(a => a.includes(q))).slice(0, 100).map(e => `:${e.name}:`);
		return [{ key: 'search', title: '検索結果', emojis: hits, foldable: false }];
	}
	const result: { key: string; title: string; emojis: string[]; foldable: boolean }[] = [];
	const recent = (stamp ? recentStamps.value : store.r.recentlyUsedEmojis.value).filter(exists);
	if (recent.length) result.push({ key: 'recent', title: stamp ? '最近使ったスタンプ' : '最近使った絵文字', emojis: recent.slice(0, 16), foldable: false });
	prefer.r.emojiPalettes.value.forEach((p, i) => {
		const emojis = p.emojis.filter(e => exists(e) && (!stamp || e.startsWith(':')));
		if (emojis.length) result.push({ key: `palette${i}`, title: `パレット ${i + 1}${p.name ? ` · ${p.name}` : ''}`, emojis, foldable: false });
	});
	for (const category of customEmojiCategories.value) {
		const emojis = customEmojis.value.filter(e => e.category === category).map(e => `:${e.name}:`);
		if (emojis.length) result.push({ key: `custom:${category}`, title: `カスタム絵文字 ／ ${category || 'その他'}`, emojis, foldable: true });
	}
	if (!stamp) {
		for (const category of unicodeEmojiCategories) {
			result.push({ key: `std:${category}`, title: `標準の絵文字 ／ ${category}`, emojis: emojiCharByCategory.get(category) ?? [], foldable: true });
		}
	}
	// スタンプで最近使った・パレットが無いときは、最初のカテゴリを開いておく(空に見えないように)
	if (stamp && result.length && result.every(s => s.foldable)) result[0].foldable = false;
	return result;
});

function toggle(key: string) {
	const next = new Set(opened.value);
	if (!next.delete(key)) next.add(key);
	opened.value = next;
}

async function jump(key: string) {
	opened.value = new Set([...opened.value, key]);
	await nextTick();
	scrollEl.value?.querySelector(`[data-section="${window.CSS.escape(key)}"]`)?.scrollIntoView({ block: 'nearest' });
}

function choose(e: string) {
	if (mode.value === 'stamp') {
		recentStamps.value = [e, ...recentStamps.value.filter(x => x !== e)].slice(0, 16);
		miLocalStorage.setItem('chatRecentStamps', JSON.stringify(recentStamps.value));
		emit('stamp', e.slice(1, -1));
	} else {
		store.set('recentlyUsedEmojis', [e, ...store.s.recentlyUsedEmojis.filter(x => x !== e)].slice(0, 32));
		emit('emoji', e);
	}
}
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	gap: 8px;
	height: min(340px, 45dvh);
	padding: 8px 10px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.tabs {
	display: flex;
	padding: 3px;
	border-radius: 10px;
	background: var(--MI_THEME-buttonBg);
}

.tab {
	flex: 1;
	height: 34px;
	border-radius: 8px;
	text-align: center;
	font-size: 13px;
}

.active {
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-weight: bold;
}

.search {
	flex: none;
	height: 36px;
	padding: 0 12px;
	border: none;
	border-radius: 10px;
	background: var(--MI_THEME-buttonBg);
	color: var(--MI_THEME-fg);
	font-size: 16px;
	-webkit-user-select: text;
	user-select: text;
}

.scroll {
	flex: 1;
	min-height: 0;
	overflow: hidden auto;
	overscroll-behavior: contain;
}

.header {
	display: block;
	width: 100%;
	padding: 6px;
	text-align: left;
	font-size: 11.5px;
	opacity: 0.7;
}

.grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
}

.stampGrid {
	grid-template-columns: repeat(4, 1fr);
}

.item {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	min-width: 0;
	min-height: 44px;
}

.custom {
	height: 28px !important;
	max-width: 100%;
	object-fit: contain;
}

.stampGrid .custom {
	height: 52px !important;
}

.unicode {
	height: 28px;
}

.caption {
	max-width: 100%;
	overflow: clip;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 10px;
}

.bar {
	display: flex;
	flex: none;
	flex-wrap: wrap;
	max-height: 80px;
	overflow: hidden auto;
	border-top: solid 0.5px var(--MI_THEME-divider);
}

.barItem {
	flex: none;
	width: 44px;
	height: 40px;
}

.barEmoji {
	height: 22px !important;
}
</style>
