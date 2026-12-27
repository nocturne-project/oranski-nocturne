<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" :actions="headerActions" :tabs="headerTabs" :swipable="true">
	<div class="_spacer" style="--MI_SPACER-w: 700px;">
		<div v-if="pushMissing" :class="$style.notify">
			<MkPushNotificationAllowButton ref="allowButton" primary rounded inline showOnlyToRegister/>
		</div>
		<div v-else-if="!pushUsable && canAskNotification" :class="$style.notify">
			<MkButton rounded inline @click="allowNotification"><i class="ti ti-bell"></i> チャットの通知を許可</MkButton>
		</div>
		<XHome v-if="tab === 'talks'"/>
		<XFriends v-else/>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, onActivated, onMounted, ref, useTemplateRef, watch } from 'vue';
import { refreshChatUnread } from '@/utility/chat-unread.js';
import XHome from './home.home.vue';
import XFriends from './home.friends.vue';
import MkButton from '@/components/MkButton.vue';
import MkPushNotificationAllowButton from '@/components/MkPushNotificationAllowButton.vue';
import { instance } from '@/instance.js';
import { canRequestNotificationPermission } from '@/utility/chat-desktop-notification.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { ensureSignin } from '@/i.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { useRouter } from '@/router.js';
import * as os from '@/os.js';

const $i = ensureSignin();
const router = useRouter();
const tab = ref('talks');
const canAskNotification = ref(canRequestNotificationPermission());

// アプリを閉じていても届くプッシュ通知。使える端末でまだ登録していなければ、登録のボタンを出す
const pushUsable = !!instance.swPublickey && 'PushManager' in window && 'serviceWorker' in window.navigator;
const pushMissing = ref(false);
const allowButton = useTemplateRef('allowButton');
// 登録できたら、ボタンの場所は閉じたままにする。ボタン側の値をそのまま条件にすると、
// 消した途端に値が読めなくなってまた出る、を繰り返して画面がゆれる
watch(() => allowButton.value?.pushRegistrationInServer, registration => {
	if (registration) pushMissing.value = false;
});

// トークから戻ったときにも、未読の印を合わせ直す
onMounted(refreshChatUnread);
onActivated(refreshChatUnread);

onMounted(async () => {
	if (!pushUsable || window.Notification.permission === 'denied') return;
	const registration = await window.navigator.serviceWorker.ready;
	const subscription = await registration.pushManager.getSubscription();
	pushMissing.value = subscription == null || await misskeyApi('sw/show-registration', { endpoint: subscription.endpoint }) == null;
});

async function allowNotification() {
	await window.Notification.requestPermission();
	canAskNotification.value = canRequestNotificationPermission();
}

function start(ev: PointerEvent) {
	os.popupMenu([{
		text: i18n.ts._chat.individualChat,
		icon: 'ti ti-user',
		action: () => {
			os.selectUser({ localOnly: true }).then(user => {
				router.push('/chat/user/:userId', { params: { userId: user.id } });
			});
		},
	}, {
		text: i18n.ts._chat.createRoom,
		icon: 'ti ti-users-group',
		action: async () => {
			const { canceled, result } = await os.inputText({ title: i18n.ts.name, minLength: 1 });
			if (canceled) return;
			const room = await misskeyApi('chat/rooms/create', { name: result });
			router.push('/chat/room/:roomId', { params: { roomId: room.id } });
		},
	}], ev.currentTarget ?? ev.target);
}

const headerActions = computed(() => [{
	icon: 'ti ti-user-circle',
	text: 'チャットプロフィール',
	handler: () => { router.push('/chat/profile-edit'); },
}, ...($i.policies.chatAvailability === 'available' ? [{
	icon: 'ti ti-message-plus',
	text: i18n.ts.startChat,
	handler: start,
}] : [])]);

const headerTabs = computed(() => [{
	key: 'talks',
	title: 'トーク',
}, {
	key: 'friends',
	title: 'フレンド',
}]);

definePage(() => ({
	title: 'チャット',
	icon: 'ti ti-messages',
}));
</script>

<style lang="scss" module>
.notify {
	text-align: center;
	margin-bottom: 12px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}
</style>
