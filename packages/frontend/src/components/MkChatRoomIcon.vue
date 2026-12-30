<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span :class="$style.root">
	<img v-if="room.iconUrl" :src="room.iconUrl" :class="$style.image" alt="" decoding="async" draggable="false">
	<i v-else class="ti ti-users-group"></i>
</span>
</template>

<script lang="ts" setup>
import * as Misskey from 'misskey-js';

defineProps<{
	room: Pick<Misskey.entities.ChatRoom, 'iconUrl'>;
}>();
</script>

<style lang="scss" module>
/* 大きさは使う側の class で変えられるように、詳細度を 0 にする */
:where(.root) {
	display: inline-flex;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	overflow: clip;
	width: 48px;
	height: 48px;
	border-radius: 100%;
	background: var(--MI_THEME-buttonBg);
}

.image {
	width: 100%;
	height: 100%;
	object-fit: cover;
	-webkit-touch-callout: none;
}
</style>
