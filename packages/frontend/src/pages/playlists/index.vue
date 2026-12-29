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
				<MkPlaylistCover
					:class="$style.cover"
					:images="(p.covers ?? []).filter(c => !isHiddenCover(c)).map(c => c.thumbnailUrl)"
					:icon="kindIcon(p)"
					:seed="p.id"
					:data-kind="p.kind ?? 'empty'"
				/>
				<span :class="$style.text">
					<span><Mfm :text="p.name" :plain="true"/></span>
					<span :class="$style.meta">{{ i18n.tsx._playlist.count({ n: p.itemCount }) }}・{{ visibilityLabel(p.visibility) }}</span>
				</span>
			</MkA>
			<MkPlaylistHowTo v-if="playlists != null" :prominent="playlists.every(p => p.itemCount === 0)"/>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, ref, onActivated } from 'vue';
import type { Playlist } from '@/utility/playlist.js';
import MkButton from '@/components/MkButton.vue';
import MkPlaylistCover from '@/components/MkPlaylistCover.vue';
import MkPlaylistHowTo from '@/components/MkPlaylistHowTo.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { createPlaylist, isHiddenCover, playlistApi, runPlaylistAction, visibilityLabel } from '@/utility/playlist.js';

const playlists = ref<Playlist[] | null>(null);

function kindIcon(p: Playlist): string {
	return p.kind === 'video' ? 'ti-video' : p.kind === 'audio' ? 'ti-music' : 'ti-playlist';
}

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

.cover {
	width: 56px;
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
