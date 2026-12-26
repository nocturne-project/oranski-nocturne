<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_s">
	<MkInfo v-if="$i.policies.chatAvailability !== 'available'">{{ $i.policies.chatAvailability === 'readonly' ? i18n.ts._chat.chatIsReadOnlyForThisAccountOrServer : i18n.ts._chat.chatNotAvailableForThisAccountOrServer }}</MkInfo>

	<input v-model="searchQuery" :class="$style.search" type="search" :placeholder="i18n.ts._chat.searchMessages" @keydown.enter="search">

	<MkFoldableSection v-if="searched && searchQuery !== ''">
		<template #header>{{ i18n.ts.searchResult }}</template>
		<div class="_gaps_s">
			<XMessage v-for="message in searchResults" :key="message.id" :message="message" :isSearchResult="true"/>
		</div>
	</MkFoldableSection>

	<XStatusRow/>

	<div :class="$style.chips">
		<button v-for="c in CHIPS" :key="c.key" class="_button" :class="[$style.chip, { [$style.active]: filter === c.key }]" @click="filter = c.key">{{ c.label }}</button>
	</div>

	<XTalks v-if="filter === 'all'"/>
	<XInvitations v-else-if="filter === 'invitations'"/>
	<XJoiningRooms v-else-if="filter === 'joining'"/>
	<XOwnedRooms v-else/>
</div>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import * as Misskey from 'misskey-js';
import XMessage from './XMessage.vue';
import XTalks from './XTalks.vue';
import XStatusRow from './XStatusRow.vue';
import XInvitations from './home.invitations.vue';
import XJoiningRooms from './home.joiningRooms.vue';
import XOwnedRooms from './home.ownedRooms.vue';
import { i18n } from '@/i18n.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { ensureSignin } from '@/i.js';
import MkFoldableSection from '@/components/MkFoldableSection.vue';
import MkInfo from '@/components/MkInfo.vue';

const CHIPS = [
	{ key: 'all', label: 'すべて' },
	{ key: 'invitations', label: '招待' },
	{ key: 'joining', label: '参加中のルーム' },
	{ key: 'owned', label: '作成したルーム' },
] as const;

const $i = ensureSignin();

const filter = ref<typeof CHIPS[number]['key']>('all');
const searchQuery = ref('');
const searched = ref(false);
const searchResults = ref<Misskey.entities.ChatMessage[]>([]);

async function search() {
	if (searchQuery.value === '') return;
	searchResults.value = await misskeyApi('chat/messages/search', { query: searchQuery.value });
	searched.value = true;
}
</script>

<style lang="scss" module>
.search {
	height: 40px;
	padding: 0 14px;
	border: none;
	border-radius: 10px;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	font-size: 16px;
}

.chips {
	display: flex;
	gap: 6px;
	overflow-x: auto;
}

.chip {
	flex: none;
	height: 32px;
	padding: 0 12px;
	border: solid 1px var(--MI_THEME-divider);
	border-radius: 999px;
	font-size: 12px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.active {
	border-color: var(--MI_THEME-accent);
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-weight: bold;
}
</style>
