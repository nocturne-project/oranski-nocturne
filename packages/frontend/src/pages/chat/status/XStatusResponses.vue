<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="data != null && (data.reactions.length > 0 || data.comments.length > 0)" :class="$style.root">
	<div v-if="data.reactions.length > 0" :class="$style.chips">
		<button v-for="g in groups" :key="g.reaction" class="_button" :class="$style.chip" :aria-label="`${g.reaction} ${g.count}`" @click="open('reactions', g.reaction)">
			<MkReactionIcon :reaction="g.reaction" :class="$style.icon"/>
			<span>{{ g.count }}</span>
		</button>
		<button class="_button" :class="$style.people" @click="open('reactions', null)">{{ i18n.tsx._chatStatus.people({ n: data.reactions.length }) }}<i class="ti ti-chevron-right"></i></button>
	</div>
	<button v-if="latest" class="_button" :class="$style.commentRow" @click="open('comments', null)">
		<MkAvatar :class="$style.smallAvatar" :user="latest.user" :link="false" :preview="false"/>
		<span :class="$style.latest"><b :class="$style.latestName">{{ latest.user.name ?? latest.user.username }}</b>{{ latest.text }}</span>
		<span :class="$style.count">{{ i18n.tsx._chatStatus.commentsCount({ n: data.comments.length }) }}<i class="ti ti-chevron-right"></i></span>
	</button>

	<div v-if="sheet != null" :class="$style.backdrop" @click="sheet = null"></div>
	<section v-if="sheet != null" :class="$style.sheet" :aria-label="sheet === 'reactions' ? i18n.ts._chatStatus.reactions : i18n.ts._chatStatus.comment">
		<div :class="$style.handle"></div>
		<div :class="$style.sheetHead">
			<h2 :class="$style.title">{{ sheet === 'reactions' ? i18n.ts._chatStatus.reactions : `${i18n.ts._chatStatus.comment} ${data.comments.length}` }}</h2>
			<button class="_button" :class="$style.close" :aria-label="i18n.ts.close" @click="sheet = null"><i class="ti ti-x"></i></button>
		</div>
		<div v-if="sheet === 'reactions'" :class="$style.tabs">
			<button class="_button" :class="[$style.tab, { [$style.current]: filter == null }]" :aria-pressed="filter == null" @click="filter = null">{{ i18n.ts.all }}<span>{{ data.reactions.length }}</span></button>
			<button v-for="g in groups" :key="g.reaction" class="_button" :class="[$style.tab, { [$style.current]: filter === g.reaction }]" :aria-pressed="filter === g.reaction" @click="filter = g.reaction">
				<MkReactionIcon :reaction="g.reaction" :class="$style.tabIcon"/><span>{{ g.count }}</span>
			</button>
		</div>
		<div :class="$style.list">
			<template v-if="sheet === 'reactions'">
				<MkA v-for="r in shown" :key="r.user.id" :class="$style.row" :to="`/chat/profile/${r.user.id}`" @click="emit('leave')">
					<MkAvatar :class="$style.avatar" :user="r.user" :link="false" :preview="false"/>
					<span :class="$style.who">
						<span>{{ r.user.name ?? r.user.username }}</span>
						<span :class="$style.sub">@{{ r.user.username }}</span>
					</span>
					<MkReactionIcon :reaction="r.reaction" :class="$style.icon"/>
				</MkA>
			</template>
			<template v-else>
				<MkA v-for="c in data.comments" :key="c.id" :class="$style.row" :to="`/chat/user/${c.user.id}`" :aria-label="i18n.tsx._chatStatus.openChatWith({ name: c.user.name ?? c.user.username })" @click="emit('leave')">
					<MkAvatar :class="$style.avatar" :user="c.user" :link="false" :preview="false"/>
					<span :class="$style.who">
						<span :class="$style.commentHead">
							<span>{{ c.user.name ?? c.user.username }}</span>
							<span :class="$style.sub">{{ chatDateTime(c.createdAt) }}</span>
						</span>
						<span :class="$style.commentText">{{ c.text }}</span>
					</span>
				</MkA>
			</template>
		</div>
	</section>
</div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import type { StatusInteractions } from './status-media.js';
import { chatDateTime } from '../chat-util.js';
import MkA from '@/components/global/MkA.vue';
import MkReactionIcon from '@/components/MkReactionIcon.vue';
import { i18n } from '@/i18n.js';

const props = defineProps<{ data: StatusInteractions | null }>();

const emit = defineEmits<{
	(ev: 'leave'): void;
}>();

const sheet = ref<'reactions' | 'comments' | null>(null);
const filter = ref<string | null>(null);

const groups = computed(() => {
	const counts = new Map<string, number>();
	for (const r of props.data?.reactions ?? []) counts.set(r.reaction, (counts.get(r.reaction) ?? 0) + 1);
	return [...counts].map(([reaction, count]) => ({ reaction, count })).sort((a, b) => b.count - a.count);
});
const shown = computed(() => (props.data?.reactions ?? []).filter(r => filter.value == null || r.reaction === filter.value));
const latest = computed(() => props.data?.comments.at(-1) ?? null);

function open(kind: 'reactions' | 'comments', reaction: string | null) {
	filter.value = reaction;
	sheet.value = kind;
}
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: 6px;
	width: min(100%, 342px);
}

.chips {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px;
	max-height: 86px;
	overflow-y: auto;
}

.chip {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	height: 40px;
	min-width: 44px;
	padding: 0 10px;
	border-radius: 10px;
	background: rgba(255, 255, 255, 0.16);
	color: #fff;
	font-size: 14px;
}

.icon {
	height: 22px;
	max-width: 80px;
	object-fit: contain;
	font-size: 20px;
	line-height: 1;
	pointer-events: none;
}

.people {
	display: flex;
	align-items: center;
	gap: 2px;
	height: 44px;
	margin-left: auto;
	padding-left: 8px;
	color: #fff;
	font-size: 13px;
}

.commentRow {
	display: flex;
	align-items: center;
	gap: 8px;
	height: 44px;
	padding: 0 10px;
	border-radius: 22px;
	background: rgba(255, 255, 255, 0.07);
	color: #fff;
	text-align: left;
}

.smallAvatar {
	flex: none;
	width: 26px;
	height: 26px;
}

.latest {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 13px;
}

.latestName {
	margin-right: 1em;
	font-weight: normal;
}

.count {
	display: flex;
	flex: none;
	align-items: center;
	gap: 2px;
	font-size: 12px;
	color: #a79db8;
}

.backdrop {
	position: absolute;
	inset: 0;
	z-index: 1;
}

.sheet {
	position: absolute;
	left: 0;
	right: 0;
	bottom: 0;
	z-index: 2;
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	height: min(440px, 70%);
	max-width: 500px;
	margin: 0 auto;
	padding: 10px 18px max(10px, env(safe-area-inset-bottom));
	border-radius: 24px 24px 0 0;
	background: #35303f;
	color: #e4d1e0;
}

.handle {
	flex: none;
	width: 36px;
	height: 4px;
	margin: 0 auto 6px;
	border-radius: 2px;
	background: #6a627a;
}

.sheetHead {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
}

.title {
	margin: 0;
	font-size: 17px;
}

.close {
	width: 44px;
	height: 44px;
	text-align: center;
	font-size: 18px;
}

.tabs {
	display: flex;
	flex: none;
	gap: 4px;
	overflow-x: auto;
	border-bottom: solid 1px #4a4458;
}

.tab {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	gap: 6px;
	height: 44px;
	min-width: 44px;
	padding: 0 10px;
	border-bottom: solid 3px transparent;
	font-size: 14px;
}

.current {
	border-bottom-color: #be8ddf;
}

.tabIcon {
	height: 20px;
	max-width: 60px;
	object-fit: contain;
	font-size: 18px;
	line-height: 1;
}

.list {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	overscroll-behavior: contain;
}

.row {
	display: flex;
	align-items: center;
	gap: 12px;
	min-height: 62px;
	color: #e4d1e0;

	&:hover {
		text-decoration: none;
	}
}

.avatar {
	flex: none;
	width: 40px;
	height: 40px;
}

.who {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
	gap: 2px;
	font-size: 15px;
	overflow-wrap: anywhere;
}

.sub {
	font-size: 11px;
	color: #ad9fad;
}

.commentHead {
	display: flex;
	justify-content: space-between;
	align-items: baseline;
	gap: 8px;
	font-size: 13px;
}

.commentText {
	line-height: 1.5;
	color: #fff;
}
</style>
