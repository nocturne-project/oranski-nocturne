<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageScrollable">
	<header :class="$style.header">
		<MkA :class="$style.back" to="/my/drive/trash" :aria-label="i18n.ts.goBack"><i class="ti ti-chevron-left"></i></MkA>
		<h1 :class="$style.title">{{ file?.name ?? i18n.ts._driveTrash.title }}</h1>
		<span :class="$style.back"></span>
	</header>

	<MkLoading v-if="fetching"/>
	<MkError v-else-if="error" @retry="load"/>
	<div v-else-if="file == null" :class="$style.empty">{{ i18n.ts.notFound }}</div>
	<div v-else :class="$style.body">
		<div :class="$style.preview">
			<button v-if="file.isSensitive && !revealed" class="_button" :class="$style.sensitive" @click="revealed = true"><i class="ti ti-eye-exclamation"></i><strong>{{ i18n.ts.sensitive }}</strong><span>{{ i18n.ts.clickToShow }}</span></button>
			<img v-else-if="file.type.startsWith('image/')" :src="file.url" :alt="file.name" :class="$style.media"/>
			<video v-else-if="file.type.startsWith('video/')" :src="file.url" :class="$style.media" controls playsinline></video>
			<audio v-else-if="file.type.startsWith('audio/')" :src="file.url" controls></audio>
			<i v-else class="ti ti-file" :class="$style.fileIcon"></i>
		</div>
		<dl :class="$style.info">
			<div><dt>{{ i18n.ts._driveTrash.deletedAt }}</dt><dd>{{ formatTrashDate(file.deletedAt) }}</dd></div>
			<div><dt>{{ i18n.ts._driveTrash.expiresAt }}</dt><dd>{{ formatTrashDate(file.expiresAt) }}</dd></div>
			<div><dt>{{ i18n.ts._driveTrash.attachedNotes }}</dt><dd>{{ i18n.tsx._driveTrash.itemCount({ n: file.attachedNotesCount }) }}</dd></div>
		</dl>
		<div :class="$style.actions">
			<button class="_button" :class="[$style.action, $style.danger]" @click="purge"><i class="ti ti-trash"></i>{{ i18n.ts._driveTrash.deletePermanently }}</button>
			<button class="_button" :class="[$style.action, $style.primary]" @click="restore"><i class="ti ti-arrow-back-up"></i>{{ i18n.ts._driveTrash.restore }}</button>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { formatTrashDate, purgeDriveTrash, restoreDriveTrash } from '@/utility/drive-trash.js';

const props = defineProps<{
	fileId: string;
}>();

const router = useRouter();

const file = ref<Misskey.entities.DriveTrashShowResponse | null>(null);
const fetching = ref(true);
const error = ref(false);
const revealed = ref(false);

async function load() {
	fetching.value = true;
	error.value = false;
	revealed.value = false;
	try {
		file.value = await misskeyApi('drive/trash/show', { fileId: props.fileId });
	} catch (err) {
		file.value = null;
		error.value = (err as Misskey.api.APIError).code !== 'NO_SUCH_FILE';
	}
	fetching.value = false;
}

watch(() => props.fileId, load, { immediate: true });

async function restore() {
	if (file.value == null || !await restoreDriveTrash([file.value.id])) return;
	router.replace('/my/drive');
}

async function purge() {
	if (file.value == null || !await purgeDriveTrash([file.value.id], file.value.type)) return;
	router.replace('/my/drive/trash');
}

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

.back {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 44px;
	height: 44px;
	font-size: 18px;
}

.title {
	flex: 1;
	min-width: 0;
	margin: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	font-size: 16px;
	text-align: center;
}

.body {
	max-width: 640px;
	margin: 0 auto;
	padding: 16px;
}

.preview {
	display: flex;
	align-items: center;
	justify-content: center;
	min-height: 240px;
	border-radius: 12px;
	background: var(--MI_THEME-panel);
	overflow: hidden;
}

.media {
	max-width: 100%;
	max-height: 60vh;
}

.sensitive {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 6px;
	align-self: stretch;
	width: 100%;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.fileIcon {
	font-size: 64px;
	opacity: 0.6;
}

.info {
	margin: 16px 0;
	font-size: 14px;

	> div {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding: 10px 4px;
		border-bottom: solid 0.5px var(--MI_THEME-divider);
	}

	dt {
		opacity: 0.7;
	}

	dd {
		margin: 0;
	}
}

.actions {
	display: flex;
	gap: 12px;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.action {
	display: inline-flex;
	flex: 1;
	align-items: center;
	justify-content: center;
	gap: 6px;
	min-height: 48px;
	box-sizing: border-box;
	border-radius: 999px;
	font-weight: bold;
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
	padding: 96px 24px;
	text-align: center;
}
</style>
