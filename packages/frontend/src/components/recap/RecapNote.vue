<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<div :class="$style.head">
		<MkAvatar :class="$style.avatar" :user="note.user"/>
		<div :class="$style.who">
			<div :class="$style.name"><MkUserName :user="note.user" :nowrap="true"/></div>
			<div :class="$style.date">{{ dateTime(note.createdAt).full }}</div>
		</div>
	</div>
	<div v-if="body" :class="$style.text"><Mfm :text="body" :author="note.user" :plain="true" :emojiUrls="note.emojis"/></div>
	<img v-if="image" :class="$style.image" :src="image" alt=""/>
	<div :class="$style.chips">
		<span v-for="[reaction, count] in reactions" :key="reaction" :class="$style.chip"><MkReactionIcon :class="$style.emoji" :reaction="reaction" :emojiUrl="note.reactionEmojis[reaction.slice(1, -1)]"/> {{ num(count) }}</span>
		<span v-if="note.renoteCount > 0" :class="$style.chip">{{ i18n.ts._recap.renote }} {{ num(note.renoteCount) }}</span>
		<span v-if="note.repliesCount > 0" :class="$style.chip">{{ i18n.ts._recap.reply }} {{ num(note.repliesCount) }}</span>
		<span v-if="badge" :class="$style.chip">{{ badge }}</span>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import type * as Misskey from 'misskey-js';
import MkReactionIcon from '@/components/MkReactionIcon.vue';
import { i18n } from '@/i18n.js';
import { dateTime, num } from './recap-format.js';

const props = defineProps<{
	note: Misskey.entities.Note;
	badge?: string;
}>();

// CW のある投稿は、注意書きだけを出す(本文と画像は出さない)
const body = computed(() => props.note.cw != null ? `CW: ${props.note.cw}` : props.note.text);
const image = computed(() => props.note.cw != null ? null : props.note.files?.find(f => f.type.startsWith('image/') && !f.isSensitive)?.thumbnailUrl ?? null);
const reactions = computed(() => Object.entries(props.note.reactions).sort((a, b) => b[1] - a[1]).slice(0, 3));
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding: 16px;
	border-radius: 16px;
	border: 1px solid #4a4458;
	background: #342f3f;
	text-align: left;
}

.head {
	display: flex;
	align-items: center;
	gap: 12px;
}

.avatar {
	width: 40px;
	height: 40px;
	flex-shrink: 0;
}

.who {
	min-width: 0;
}

.name {
	font-size: 15px;
	font-weight: 700;
}

.date {
	font-size: 12px;
	color: #b9b1c8;
}

.text {
	font-size: 18px;
	line-height: 1.4;
	overflow: hidden;
	display: -webkit-box;
	-webkit-line-clamp: 4;
	-webkit-box-orient: vertical;
	overflow-wrap: anywhere;
}

.image {
	width: 100%;
	height: min(150px, 18dvh);
	object-fit: cover;
	border-radius: 10px;
}

.chips {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}

.chip {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	padding: 6px 12px;
	border-radius: 999px;
	border: 1px solid #4a4458;
	background: #1f1d26;
	font-size: 14px;
	font-weight: 700;
}

.emoji {
	height: 1.2em;
}
</style>
