<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :actions="headerActions">
	<div class="_spacer" style="--MI_SPACER-w: 700px;">
		<div class="_gaps">
			<MkButton primary rounded style="margin: 0 auto;" data-playlist-create @click="create"><i class="ti ti-plus"></i> {{ i18n.ts._playlist.create }}</MkButton>
			<MkLoading v-if="playlists == null"/>
			<div v-else-if="playlists.length === 0" :class="$style.empty">{{ i18n.ts._playlist.empty }}</div>
			<MkA v-for="p in playlists" v-else :key="p.id" :to="`/playlists/${p.id}`" class="_panel" :class="$style.row" data-playlist-row>
				<i class="ti" :class="[$style.icon, p.kind === 'video' ? 'ti-video' : p.kind === 'audio' ? 'ti-music' : 'ti-playlist']" :data-kind="p.kind ?? 'empty'"></i>
				<span :class="$style.text">
					<span>{{ p.name }}</span>
					<span :class="$style.meta">{{ i18n.tsx._playlist.count({ n: p.itemCount }) }}・{{ visibilityLabel(p.visibility) }}</span>
				</span>
			</MkA>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, ref, onActivated } from 'vue';
import type { Playlist } from '@/utility/playlist.js';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { createPlaylist, playlistApi, runPlaylistAction, visibilityLabel } from '@/utility/playlist.js';

const playlists = ref<Playlist[] | null>(null);

async function load() {
	await runPlaylistAction(async () => {
		playlists.value = await playlistApi<Playlist[]>('list');
	});
}

async function create() {
	if (await createPlaylist() != null) await load();
}

load();
onActivated(load);

const headerActions = computed(() => []);

definePage(() => ({
	title: i18n.ts._playlist.title,
	icon: 'ti ti-playlist',
}));
</script>

<style lang="scss" module>
.empty {
	text-align: center;
	opacity: 0.7;
}

.row {
	display: flex;
	align-items: center;
	gap: 12px;
	min-height: 44px;
	padding: 12px;
}

.icon {
	font-size: 24px;
}

.text {
	display: flex;
	flex-direction: column;
	min-width: 0;
	overflow-wrap: anywhere;
}

.meta {
	font-size: 0.85em;
	opacity: 0.7;
}
</style>
