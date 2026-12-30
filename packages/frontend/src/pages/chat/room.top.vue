<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="pinned != null" :class="$style.root">
	<div v-if="pinned != null" :class="$style.pinned" data-chat-pinned>
		<button class="_button" :class="$style.pinnedBody" :aria-expanded="expanded" @click="expanded = !expanded">
			<i class="ti ti-pin" :class="$style.pinIcon" :aria-label="i18n.ts._chat.pinnedMessage"></i>
			<span :class="[$style.pinnedText, { [$style.expanded]: expanded }]"><MkUserName v-if="pinned.fromUser" :user="pinned.fromUser" :class="$style.pinnedName"/> {{ pinnedText }}</span>
		</button>
		<button class="_button" :class="$style.pinnedMenu" :title="i18n.ts.menu" :aria-label="i18n.ts.menu" @click="showMenu"><i class="ti ti-dots"></i></button>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import type { NormalizedChatMessage } from './room.vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';

const props = defineProps<{
	room: Misskey.entities.ChatRoom;
	pinned: NormalizedChatMessage | Misskey.entities.ChatMessageLite | null;
}>();

const emit = defineEmits<{
	(ev: 'unpin'): void;
}>();

const expanded = ref(false);

watch(() => props.pinned?.id, () => { expanded.value = false; });

const pinnedText = computed(() => {
	if (props.pinned == null) return '';
	return props.pinned.text ?? props.pinned.file?.name ?? '';
});

function showMenu(ev: PointerEvent) {
	os.popupMenu([{
		text: i18n.ts._chat.unpinMessage,
		icon: 'ti ti-pinned-off',
		action: () => { emit('unpin'); },
	}], ev.currentTarget ?? ev.target);
}
</script>

<style lang="scss" module>
.root {
	background: var(--MI_THEME-panel);
	border-bottom: solid 0.5px var(--MI_THEME-divider);
}

.pinned {
	display: flex;
	align-items: flex-start;
}

.pinnedBody {
	display: flex;
	flex: 1;
	gap: 8px;
	min-width: 0;
	min-height: 44px;
	padding: 12px;
	font-size: 13px;
	text-align: left;
	-webkit-touch-callout: none;
}

.pinIcon {
	flex: none;
	margin-top: 2px;
	color: var(--MI_THEME-accent);
}

.pinnedText {
	min-width: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.expanded {
	max-height: 30dvh;
	overflow-y: auto;
	white-space: pre-wrap;
	overflow-wrap: anywhere;
	-webkit-user-select: text;
	user-select: text;
}

.pinnedName {
	font-weight: bold;
}

.pinnedMenu {
	flex: none;
	width: 44px;
	height: 44px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}
</style>
