<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="ui.urlRow">
	<span class="_selectableAtomic">{{ value }}</span>
	<button class="_button" type="button" @click="copyToClipboard(value)">{{ i18n.ts.copy }}</button>
</div>
</template>

<script lang="ts" setup>
import ui from './recap-ui.module.scss';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import { i18n } from '@/i18n.js';

defineProps<{
	value: string;
}>();
</script>
