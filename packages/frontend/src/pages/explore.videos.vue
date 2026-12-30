<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_spacer" style="--MI_SPACER-w: 1200px;">
	<div class="_gaps_s">
		<div style="text-align: center;">
			<h2 style="margin: 0;">
				<i class="ti ti-movie" style="margin-right: 0.5em;"></i>
				{{ i18n.ts.popularVideos }}
			</h2>
		</div>

		<!-- 全体のハイライトに動画・音声が無い日は、区画ごと出さない -->
		<MkFoldableSection v-show="featuredPaginator.items.value.length > 0" class="_margin" persistKey="explore-videos-featured">
			<template #header>
				<i class="ti ti-star ti-fw" style="margin-right: 0.5em;"></i>
				{{ i18n.ts.featuredVideos }}
			</template>
			<MkVideoGallery :paginator="featuredPaginator"/>
		</MkFoldableSection>

		<MkFoldableSection class="_margin" persistKey="explore-videos-ranking">
			<template #header>
				<i class="ti ti-trophy ti-fw" style="margin-right: 0.5em;"></i>
				{{ i18n.ts.videoRanking }}
			</template>
			<MkVideoGallery :paginator="rankingPaginator"/>
		</MkFoldableSection>

		<MkFoldableSection class="_margin" persistKey="explore-videos-recent">
			<template #header>
				<i class="ti ti-clock ti-fw" style="margin-right: 0.5em;"></i>
				{{ i18n.ts.recentVideos }}
			</template>
			<MkVideoGallery :paginator="recentPaginator"/>
		</MkFoldableSection>
	</div>
</div>
</template>

<script lang="ts" setup>
import { markRaw } from 'vue';
import MkVideoGallery from '@/components/MkVideoGallery.vue';
import MkFoldableSection from '@/components/MkFoldableSection.vue';
import { i18n } from '@/i18n.js';
import { Paginator } from '@/utility/paginator.js';

const featuredPaginator = markRaw(new Paginator('notes/highlight-videos', {
	limit: 18,
}));

const rankingPaginator = markRaw(new Paginator('notes/video-ranking', {
	limit: 18,
	offsetMode: true,
}));

const recentPaginator = markRaw(new Paginator('notes/video', {
	limit: 18,
}));
</script>
