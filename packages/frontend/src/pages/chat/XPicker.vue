<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root" data-stamp-keep-open>
	<div :class="$style.tabs">
		<button v-for="t in (['emoji', 'stamp'] as const)" :key="t" class="_button" :class="[$style.tab, { [$style.active]: mode === t }]" @click="mode = t">{{ t === 'emoji' ? '絵文字' : 'スタンプ' }}</button>
	</div>
	<input v-model="query" :class="$style.search" type="search" :placeholder="mode === 'emoji' ? '絵文字を検索' : 'スタンプを検索'">
	<div :key="mode" :class="$style.scroll">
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
			<div v-if="!s.emojis.length" :class="$style.note">このパレットにはカスタム絵文字がありません(スタンプで送れるのはカスタム絵文字だけです)</div>
		</section>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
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
let recentStamps: string[] = JSON.parse(miLocalStorage.getItem('chatRecentStamps') ?? '[]');
// 送るたびに並びを変えると、開いたままの一覧で押す位置がずれる。次に開くかタブを切り替えるまで固定する
const shownRecentStamps = ref(recentStamps);
watch(mode, () => shownRecentStamps.value = recentStamps);

const exists = (e: string) => !e.startsWith(':') || customEmojisMap.has(e.slice(1, -1));

// 順番(絵文字): 最近使った → 自分のパレット → カスタム絵文字のカテゴリ → 標準
// 順番(スタンプ): 自分のパレット → 最近使った → カスタム絵文字のカテゴリ。パレットは最初に見せる
const sections = computed(() => {
	const stamp = mode.value === 'stamp';
	const q = query.value.trim().toLowerCase();
	if (q) {
		const hits = customEmojis.value.filter(e => e.name.includes(q) || e.aliases.some(a => a.includes(q))).slice(0, 100).map(e => `:${e.name}:`);
		return [{ key: 'search', title: '検索結果', emojis: hits, foldable: false }];
	}
	const result: { key: string; title: string; emojis: string[]; foldable: boolean }[] = [];
	const recent = (stamp ? shownRecentStamps.value : store.r.recentlyUsedEmojis.value).filter(exists);
	const recentSection = recent.length ? [{ key: 'recent', title: stamp ? '最近使ったスタンプ' : '最近使った絵文字', emojis: recent.slice(0, 16), foldable: false }] : [];
	if (!stamp) result.push(...recentSection);
	prefer.r.emojiPalettes.value.forEach((p, i) => {
		const emojis = p.emojis.filter(e => exists(e) && (!stamp || e.startsWith(':')));
		// スタンプは送れるものが無くてもパレットの区画を出す(既定のパレットは Unicode だけ)
		if (emojis.length || stamp) result.push({ key: `palette${i}`, title: `パレット ${i + 1}${p.name ? ` · ${p.name}` : ''}`, emojis, foldable: false });
	});
	if (stamp) result.push(...recentSection);
	for (const category of customEmojiCategories.value) {
		const emojis = customEmojis.value.filter(e => e.category === category).map(e => `:${e.name}:`);
		if (emojis.length) result.push({ key: `custom:${category}`, title: category || 'その他', emojis, foldable: true });
	}
	if (!stamp) {
		for (const category of unicodeEmojiCategories) {
			result.push({ key: `std:${category}`, title: `標準の絵文字 ／ ${category}`, emojis: emojiCharByCategory.get(category) ?? [], foldable: true });
		}
	}
	// スタンプで最近使った・パレットが無いときは、最初のカテゴリを開いておく(空に見えないように)
	const first = result.find(s => s.foldable);
	if (stamp && first && !result.some(s => !s.foldable && s.emojis.length)) first.foldable = false;
	return result;
});

function toggle(key: string) {
	const next = new Set(opened.value);
	if (!next.delete(key)) next.add(key);
	opened.value = next;
}

function choose(e: string) {
	if (mode.value === 'stamp') {
		recentStamps = [e, ...recentStamps.filter(x => x !== e)].slice(0, 16);
		miLocalStorage.setItem('chatRecentStamps', JSON.stringify(recentStamps));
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

.note {
	padding: 2px 6px 8px;
	font-size: 11px;
	opacity: 0.6;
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
</style>
