<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<span :class="$style.added">{{ i18n.ts._termsPage.added }} {{ i18n.tsx._termsPage.places({ n: added }) }}</span>
	<span>{{ i18n.ts._termsPage.changed }} {{ i18n.tsx._termsPage.places({ n: changed }) }}</span>
	<span :class="$style.removed">{{ i18n.ts._termsPage.removed }} {{ i18n.tsx._termsPage.places({ n: removed }) }}</span>
</div>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';

defineProps<{
	added: number;
	changed: number;
	removed: number;
}>();
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-wrap: wrap;
	gap: 4px 16px;
	font-size: 0.9em;
}

.added {
	color: #a9d1ff;
}

.removed {
	color: #ffc08a;
}

html[data-color-scheme=light] {
	.added {
		color: #1f5fa8;
	}

	.removed {
		color: #9a4d00;
	}
}
</style>
