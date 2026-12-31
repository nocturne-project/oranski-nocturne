<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.chatContainer">
<PageWithHeader v-model:tab="tab" :reversed="tab === 'chat'" :tabs="[]" :actions="headerActions" :back="goBack" :class="$style.scrollArea">
	<div v-if="tab === 'chat'" class="_spacer" style="--MI_SPACER-w: 700px;">
		<div class="_gaps">
			<div v-if="pinnedOnly" :class="$style.pinnedBar">
				<button class="_button" :class="$style.pinnedBarButton" data-chat-pinned-bar @click="setPinnedOnly(false)">{{ i18n.ts._chat.showingPinned }} <b>{{ i18n.ts._chat.showAllMessages }}</b></button>
			</div>

			<div v-if="initializing">
				<MkLoading/>
			</div>

			<MkResult v-else-if="fetchError != null" :type="fetchError"/>

			<MkLoading v-else-if="switchingPinned"/>

			<div v-else-if="messages.length === 0 && pinnedOnly" :class="$style.noPinned">
				{{ i18n.ts._chat.noPinnedMessages }}
			</div>

			<div v-else-if="messages.length === 0">
				<div class="_gaps" style="text-align: center;">
					<div>{{ i18n.ts._chat.noMessagesYet }}</div>
					<template v-if="user">
						<div v-if="user.chatScope === 'followers'">{{ i18n.ts._chat.thisUserAllowsChatOnlyFromFollowers }}</div>
						<div v-else-if="user.chatScope === 'following'">{{ i18n.ts._chat.thisUserAllowsChatOnlyFromFollowing }}</div>
						<div v-else-if="user.chatScope === 'mutual'">{{ i18n.ts._chat.thisUserAllowsChatOnlyFromMutualFollowing }}</div>
						<div v-else-if="user.chatScope === 'none'">{{ i18n.ts._chat.thisUserNotAllowedChatAnyone }}</div>
					</template>
					<template v-else-if="room">
						<div>{{ i18n.ts._chat.inviteUserToChat }}</div>
					</template>
				</div>
			</div>

			<div v-else ref="timelineEl" :class="$style.timeline">
				<div v-if="canFetchMore">
					<MkButton :class="$style.more" :wait="moreFetching" primary rounded @click="fetchMore">{{ i18n.ts.loadMore }}</MkButton>
				</div>

				<TransitionGroup
					:enterActiveClass="prefer.s.animation ? $style.transition_x_enterActive : ''"
					:leaveActiveClass="prefer.s.animation ? $style.transition_x_leaveActive : ''"
					:enterFromClass="prefer.s.animation ? $style.transition_x_enterFrom : ''"
					:leaveToClass="prefer.s.animation ? $style.transition_x_leaveTo : ''"
					:moveClass="prefer.s.animation ? $style.transition_x_move : ''"
					tag="div" :class="$style.timeline"
				>
					<template v-for="row in rows" :key="row.key">
						<div v-if="row.date" :class="$style.dateDivider">{{ row.date }}</div>
						<XMessage v-else :message="row.message!" :grouped="row.grouped" :inRoom="room != null" :showName="room != null && prefer.s['chat.showSenderName']" :canReply="canReply" @pin="setPinned" @reply="startReply"/>
					</template>
				</TransitionGroup>
			</div>

			<div v-if="user && (!user.canChat || user.host !== null)">
				<MkInfo warn>{{ i18n.ts._chat.chatNotAvailableInOtherAccount }}</MkInfo>
			</div>

			<MkInfo v-if="$i.policies.chatAvailability !== 'available'" warn>{{ $i.policies.chatAvailability === 'readonly' ? i18n.ts._chat.chatIsReadOnlyForThisAccountOrServer : i18n.ts._chat.chatNotAvailableForThisAccountOrServer }}</MkInfo>
		</div>
	</div>

	<div v-else-if="tab === 'search'" class="_spacer" style="--MI_SPACER-w: 700px;">
		<XSearch :userId="userId" :roomId="roomId"/>
	</div>

	<div v-else-if="tab === 'members'" class="_spacer" style="--MI_SPACER-w: 700px;">
		<XMembers v-if="room != null" :room="room" @inviteUser="inviteUser"/>
	</div>

	<div v-else-if="tab === 'info'" class="_spacer" style="--MI_SPACER-w: 700px;">
		<XInfo v-if="room != null" :room="room" @updated="r => room = r"/>
	</div>

</PageWithHeader>

	<!-- iOS Safari対応: フォームをMkStickyContainerのsticky footerの外に配置 -->
	<!-- _pageScrollableReversed (column-reverse + overflow: clip) 内の -->
	<!-- sticky要素はiOS Safariで背景が描画されないため、スクロールコンテナの外に出す -->
	<div v-if="tab === 'chat'" :class="$style.bottomArea">
		<div v-if="typingUsers.length > 0" :class="$style.typing">
			<template v-if="typingUsers.length <= 2">
				<I18n :src="i18n.ts.typingUsers" textTag="span">
					<template #users>
						<b v-for="typer in typingUsers" :key="typer.id" :class="$style.user">
							<MkUserName class="name" :user="typer" />
						</b>
					</template>
				</I18n>
			</template>
			<template v-else>
				<span>{{ i18n.ts.multipleUsersTyping }}</span>
			</template>
			<MkEllipsis />
		</div>
		<Transition name="fade">
			<div v-show="showIndicator" :class="$style.new">
				<button class="_buttonPrimary" :class="$style.newButton" @click="onIndicatorClick">
					<i class="fas ti-fw fa-arrow-circle-down" :class="$style.newIcon"></i>{{ i18n.ts._chat.newMessage }}
				</button>
			</div>
		</Transition>
		<XForm v-if="initialized" :user="user" :room="room" :isSecretMessageMode="isSecretMessageMode" :onTyping="handleTyping" :onTypingStop="handleTypingStop" :onToggleSecret="toggleSecretMode" :replyTo="replyTo" :class="$style.form" @clearReply="replyTo = null"/>
	</div>
</div>
</template>

<script lang="ts" setup>
import { ref, useTemplateRef, computed, watch, onMounted, onBeforeUnmount, onDeactivated, onActivated } from 'vue';
import * as Misskey from 'misskey-js';
import { getScrollContainer } from '@@/js/scroll.js';
import XMessage from './XMessage.vue';
import XForm from './room.form.vue';
import XSearch from './room.search.vue';
import XMembers from './room.members.vue';
import XInfo from './room.info.vue';
import { toChatReply } from './reply.js';
import type { ChatReply } from './reply.js';
import { chatDate } from './chat-util.js';
import { refreshChatUnread } from '@/utility/chat-unread.js';
import type { MenuItem } from '@/types/menu.js';
import type { PageHeaderItem } from '@/types/page-header.js';
import * as os from '@/os.js';
import { useStream } from '@/stream.js';
import { userPage } from '@@/js/user.js';
import * as sound from '@/utility/sound.js';
import { i18n } from '@/i18n.js';
import { ensureSignin } from '@/i.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { definePage } from '@/page.js';
import { prefer } from '@/preferences.js';
import MkButton from '@/components/MkButton.vue';
import { useRouter } from '@/router.js';
import { useMutationObserver } from '@/composables/use-mutation-observer.js';
import MkInfo from '@/components/MkInfo.vue';
import I18n from '@/components/global/I18n.vue';
import MkUserName from '@/components/global/MkUserName.vue';
import MkEllipsis from '@/components/global/MkEllipsis.vue';

const $i = ensureSignin();
const router = useRouter();

const props = defineProps<{
	userId?: string;
	roomId?: string;
}>();

const isSecretMessageMode = ref(false);

export type NormalizedChatMessage = Omit<Misskey.entities.ChatMessageLite, 'fromUser' | 'reactions'> & {
	fromUser: Misskey.entities.UserLite;
	reactions: (Misskey.entities.ChatMessageLite['reactions'][number] & {
		user: Misskey.entities.UserLite;
	})[];
	reads?: string[]; // 既読ユーザーIDの配列
	expiresAt?: string | null;
	isSystemMessage?: boolean;
	isPinned?: boolean;
	meta?: Record<string, any> | null;
};

const initializing = ref(false);
const initialized = ref(false);
const initializeId = ref(0); // 初期化IDで重複防止
const fetchError = ref<'notFound' | 'error' | null>(null);
const moreFetching = ref(false);
const messages = ref<NormalizedChatMessage[]>([]);
const canFetchMore = ref(false);
const user = ref<Misskey.entities.UserDetailed | null>(null);
const room = ref<Misskey.entities.ChatRoom | null>(null);
type ChatChannel = Misskey.Channels['chatUser'] | Misskey.Channels['chatRoom'];
const connection = ref<Misskey.IChannelConnection<ChatChannel> | null>(null);
const streamInstance = ref<any>(null); // ストリームインスタンスを保持
const showIndicator = ref(false);
const typingUsers = ref<Misskey.entities.UserLite[]>([]);
const typingTimers = new Map<string, number>();
// 重複イベント防止用のSets
const processedMessageIds = new Set<string>();
const processedReactionIds = new Set<string>();
const processedDeleteIds = new Set<string>();
const processedReadIds = new Set<string>();
const timelineEl = useTemplateRef('timelineEl');
// 日付の区切りと、同じ人の連続(名前・アイコン・しっぽは最初だけ)
const rows = computed(() => {
	const result: { key: string; date?: string; message?: NormalizedChatMessage; grouped?: boolean }[] = [];
	let prevDate = '';
	let prevFrom: string | null = null;
	for (const message of messages.value.toReversed()) {
		const date = chatDate(message.createdAt);
		if (date !== prevDate) {
			result.push({ key: `date:${date}`, date });
			prevFrom = null;
		}
		result.push({ key: message.id, message, grouped: prevFrom === message.fromUserId });
		prevDate = date;
		prevFrom = message.isSystemMessage ? null : message.fromUserId;
	}
	return result;
});
const memberCount = ref<number | null>(null);

// 返信先(スワイプかメニューで選んだメッセージ)
const replyTo = ref<ChatReply | null>(null);
const canReply = computed(() => room.value != null || (user.value != null && user.value.canChat && user.value.host === null));

function startReply(message: NormalizedChatMessage) {
	replyTo.value = toChatReply(message);
}

const pinnedOnly = ref(false);
const switchingPinned = ref(false);
let timelineId = 0; // 絞り込みを切り替えた後に、前の読み込みの結果が混ざらないようにする

// ピン留めだけの表示と通常の表示を切り替える。どちらもサーバーから読み直す
async function setPinnedOnly(value: boolean) {
	const target = props.userId != null ? { userId: user.value?.id } : { roomId: room.value?.id };
	if (target.userId == null && target.roomId == null) return;
	const id = ++timelineId;
	pinnedOnly.value = value;
	switchingPinned.value = true;
	messages.value = [];
	canFetchMore.value = false;
	moreFetching.value = false;
	try {
		const LIMIT = 20;
		const res = target.userId != null
			? await misskeyApi('chat/messages/user-timeline', { userId: target.userId, limit: LIMIT, pinnedOnly: value })
			: await misskeyApi('chat/messages/room-timeline', { roomId: target.roomId!, limit: LIMIT, pinnedOnly: value });
		if (id !== timelineId) return;
		messages.value = res.map(x => normalizeMessage(x));
		canFetchMore.value = res.length === LIMIT;
		// ピン留めだけの表示の間に届いた分を、戻ったところで既読にする
		if (!value) {
			markUnreadMessagesAsRead();
			refreshChatUnread();
		}
	} catch {
		if (id === timelineId) os.alert({ type: 'error', text: i18n.ts.somethingHappened });
	} finally {
		if (id === timelineId) switchingPinned.value = false;
	}
}

function setPinned(messageId: string, isPinned: boolean) {
	if (room.value != null) {
		os.apiWithDialog('chat/rooms/pin', { roomId: room.value.id, messageId, pinned: isPinned });
	} else {
		os.apiWithDialog('chat/messages/pin', { messageId, pinned: isPinned });
	}
}

function onPinned(ctx: { messageId: string; isPinned: boolean }) {
	const message = messages.value.find(m => m.id === ctx.messageId);
	if (message != null) message.isPinned = ctx.isPinned;
	if (!pinnedOnly.value) return;
	if (!ctx.isPinned) {
		messages.value = messages.value.filter(m => m.id !== ctx.messageId);
	} else if (message == null) {
		setPinnedOnly(true);
	}
}

const SCROLL_HEAD_THRESHOLD = 200;

// column-reverseなので本来はスクロール位置の最下部への追従は不要なはずだが、おそらくブラウザのバグにより、最下部にスクロールした状態でも追従されない場合がある(スクロール位置が少数になることがあるのが関わっていそう)
// そのため補助としてMutationObserverを使って追従を行う
useMutationObserver(timelineEl, {
	subtree: true,
	childList: true,
	attributes: false,
}, () => {
	const scrollContainer = getScrollContainer(timelineEl.value)!;

	if (scrollContainer !== null && scrollContainer !== undefined && 
	scrollContainer.scrollTop !== null && scrollContainer.scrollTop !== undefined) {
		// column-reverseなのでscrollTopは負になる
		if (-scrollContainer.scrollTop < SCROLL_HEAD_THRESHOLD) {
			scrollContainer.scrollTo({
				top: 0,
				behavior: 'instant',
			});
		}
	}
});

function normalizeMessage(message: (Misskey.entities.ChatMessageLite | Misskey.entities.ChatMessage) & { reads?: string[] }): NormalizedChatMessage {
	const normalized = {
		...message,
		fromUser: message.fromUser ?? (message.fromUserId === $i.id ? $i : user.value!),
		reactions: message.reactions.map(record => ({
			...record,
			user: record.user ?? (message.fromUserId === $i.id ? user.value! : $i),
		})),
	};

	console.log('🔍 [DEBUG] normalizeMessage:', {
		originalReads: message.reads,
		normalizedReads: normalized.reads,
		messageId: message.id,
		hasReads: !!normalized.reads,
		readsLength: normalized.reads?.length || 0
	});

	return normalized;
}

async function loadSecretMode() {
	try {
		if (props.userId) {
			const result = await misskeyApi('chat/get-secret-mode-for-user' as any, { userId: props.userId }) as any;
			isSecretMessageMode.value = result?.isSecretMessageMode || false;
		} else if (props.roomId) {
			const result = await misskeyApi('chat/rooms/get-secret-mode' as any, { roomId: props.roomId }) as any;
			isSecretMessageMode.value = result?.isSecretMessageMode || false;
		}
	} catch (error) {
		console.error('Failed to load secret mode:', error);
	}
}

async function toggleSecretMode() {
	try {
		if (props.userId) {
			await (misskeyApi as any)('chat/set-secret-mode-for-user', {
				userId: props.userId,
				isSecretMessageMode: !isSecretMessageMode.value
			});
		} else if (props.roomId) {
			await (misskeyApi as any)('chat/rooms/set-secret-mode', {
				roomId: props.roomId,
				isSecretMessageMode: !isSecretMessageMode.value
			});
		}
	} catch (error) {
		console.error('Failed to toggle secret mode:', error);
		os.alert({
			type: 'error',
			text: i18n.ts.somethingHappened,
		});
	}
}

// 表示されている全てのメッセージを既読にする関数
function markAllVisibleMessagesAsRead() {
	if (window.document.hidden) {
		console.log('🔍 [DEBUG] Skipping read mark on initialization: window.document hidden');
		return;
	}

	// 自分以外からの全てのメッセージを既読にする（既読済みでも再実行）
	const othersMessages = messages.value.filter(message =>
		message.fromUserId !== $i.id
	);

	console.log('🔍 [DEBUG] Marking ALL visible messages as read on initialization:', {
		totalMessages: messages.value.length,
		othersMessagesCount: othersMessages.length,
		messageIds: othersMessages.map(m => m.id)
	});

	othersMessages.forEach(message => {
		// WebSocket経由で既読通知
		connection.value?.send('read', {
			id: message.id,
		});

		// APIで既読状態を更新
		misskeyApi('chat/messages/read', {
			messageId: message.id,
		}).then(() => {
			console.log('🔍 [DEBUG] Successfully marked message as read on initialization:', message.id);
		}).catch(err => {
			console.error('🔍 [DEBUG] Failed to mark message as read on initialization:', err);
		});
	});
}

// 未読メッセージのみを既読にする関数（ページアクティベート時用）
function markUnreadMessagesAsRead() {
	// ピン留めだけの表示では新着が見えていないので、既読にしない
	if (pinnedOnly.value) return;

	if (window.document.hidden) {
		console.log('🔍 [DEBUG] Skipping read mark: window.document hidden');
		return;
	}

	// 自分以外からのメッセージで、まだ既読していないもののみを既読にする
	const unreadMessages = messages.value.filter(message =>
		message.fromUserId !== $i.id &&
		(!message.reads || !message.reads.includes($i.id))
	);

	console.log('🔍 [DEBUG] Marking unread messages as read:', {
		totalMessages: messages.value.length,
		unreadCount: unreadMessages.length,
		unreadMessageIds: unreadMessages.map(m => m.id)
	});

	unreadMessages.forEach(message => {
		// WebSocket経由で既読通知
		connection.value?.send('read', {
			id: message.id,
		});

		// APIで既読状態を更新
		misskeyApi('chat/messages/read', {
			messageId: message.id,
		}).then(() => {
			console.log('🔍 [DEBUG] Successfully marked message as read:', message.id);
		}).catch(err => {
			console.error('🔍 [DEBUG] Failed to mark message as read:', err);
		});
	});
}

// 既存接続と状態をクリーンアップする関数
function cleanup() {
	console.log('🔍 [DEBUG] Cleaning up existing connection and state');

	// 既存接続を破棄（明示的にイベントリスナーを削除）
	if (connection.value) {
		try {
			// 明示的にイベントリスナーを削除
			connection.value.off('message', onMessage);
			(connection.value as any).off('update', onUpdate);
			connection.value.off('deleted', onDeleted);
			connection.value.off('react', onReact);
			connection.value.off('unreact', onUnreact);
			connection.value.off('read', onRead);
			connection.value.off('typing', onTyping);
			connection.value.off('typingStop', onTypingStop);
			(connection.value as any).off('pinned', onPinned);
			console.log('🔍 [DEBUG] Explicitly removed all event listeners');
		} catch (e) {
			console.warn('🔍 [DEBUG] Error removing event listeners:', e);
		}

		connection.value.dispose();
		connection.value = null;
	}

	// ストリームインスタンスもクリーンアップ
	if (streamInstance.value) {
		try {
			streamInstance.value = null;
			console.log('🔍 [DEBUG] Cleared stream instance');
		} catch (e) {
			console.warn('🔍 [DEBUG] Error clearing stream instance:', e);
		}
	}

	// タイマーをすべてクリア
	for (const timer of typingTimers.values()) {
		window.clearTimeout(timer);
	}
	typingTimers.clear();
	console.log('🔍 [DEBUG] Cleared all typing timers');

	// 状態をリセット
	messages.value = [];
	replyTo.value = null;
	timelineId++;
	pinnedOnly.value = false;
	switchingPinned.value = false;
	user.value = null;
	room.value = null;
	typingUsers.value = [];
	canFetchMore.value = false;
	showIndicator.value = false;
	// 重複チェック用Setもすべてクリア
	processedMessageIds.clear();
	processedReactionIds.clear();
	processedDeleteIds.clear();
	processedReadIds.clear();

	// イベントリスナーを削除（存在する場合のみ）
	try {
		window.document.removeEventListener('visibilitychange', onVisibilitychange);
	} catch (e) {
		// イベントリスナーが存在しない場合は無視
	}
}

function toFetchError(err: unknown): 'notFound' | 'error' {
	const code = (err as { code?: string } | null)?.code;
	return code === 'NO_SUCH_ROOM' || code === 'NO_SUCH_USER' ? 'notFound' : 'error';
}

async function initialize() {
	const LIMIT = 20;

	if (initializing.value) {
		console.log('🔍 [DEBUG] Already initializing, skipping duplicate request');
		return;
	}

	// 新しい初期化IDを生成して重複防止
	const currentInitId = ++initializeId.value;
	console.log('🔍 [DEBUG] Initializing chat:', {
		userId: props.userId,
		roomId: props.roomId,
		initId: currentInitId
	});

	initializing.value = true;
	initialized.value = false;
	fetchError.value = null;

	// 既存の接続と状態をクリーンアップ
	cleanup();

	if (props.userId) {
		const result = await Promise.all([
			misskeyApi('users/show', { userId: props.userId }),
			misskeyApi('chat/messages/user-timeline', { userId: props.userId, limit: LIMIT }),
		]).catch(err => {
			fetchError.value = toFetchError(err);
			return null;
		});

		if (result == null) {
			initializing.value = false;
			return;
		}

		const [u, m] = result;

		user.value = u;
		messages.value = m.map(x => normalizeMessage(x));

		if (messages.value.length === LIMIT) {
			canFetchMore.value = true;
		}

		// 初期化途中で別のinitializeが呼ばれた場合は中断
		if (currentInitId !== initializeId.value) {
			console.log('🔍 [DEBUG] Initialize cancelled due to newer request:', currentInitId);
			initializing.value = false;
			return;
		}

		// ストリームインスタンスを取得・保持
		if (!streamInstance.value) {
			streamInstance.value = useStream();
		}

	const channel = streamInstance.value.useChannel('chatUser', {
		otherId: user.value.id,
	});
	connection.value = channel;
	channel.on('message', onMessage);
	(channel as any).on('update', onUpdate);
	channel.on('deleted', onDeleted);
	channel.on('react', onReact);
	channel.on('unreact', onUnreact);
	channel.on('read', onRead);
	channel.on('typing', onTyping);
	channel.on('typingStop', onTypingStop);
	(channel as any).on('pinned', onPinned);

		console.log('🔍 [DEBUG] Set up chatUser connection with listeners');
	} else if (props.roomId) {
		const [rResult, mResult] = await Promise.allSettled([
			misskeyApi('chat/rooms/show', { roomId: props.roomId }),
			misskeyApi('chat/messages/room-timeline', { roomId: props.roomId, limit: LIMIT }),
		]);

		if (rResult.status === 'rejected') {
			fetchError.value = toFetchError(rResult.reason);
			initializing.value = false;
			return;
		}

		const r = rResult.value as Misskey.entities.ChatRoomsShowResponse;

		// 初期化途中で別のinitializeが呼ばれた場合は中断
		if (currentInitId !== initializeId.value) {
			console.log('🔍 [DEBUG] Initialize cancelled due to newer request:', currentInitId);
			initializing.value = false;
			return;
		}

		if (r.invitationExists) {
			const confirm = await os.confirm({
				type: 'question',
				title: r.name,
				text: i18n.ts._chat.youAreNotAMemberOfThisRoomButInvited + '\n' + i18n.ts._chat.doYouAcceptInvitation,
			});
			if (confirm.canceled) {
				initializing.value = false;
				router.push('/chat');
				return;
			} else {
				await os.apiWithDialog('chat/rooms/join', { roomId: r.id });
				initializing.value = false;
				// 再帰ではなく、フラグをリセットしてからinitializeを呼ぶ
				window.setTimeout(() => initialize(), 100);
				return;
			}
		}

		// ルーム情報は取れても、タイムラインの取得だけ失敗することがある（通信エラーなど）
		if (mResult.status === 'rejected') {
			fetchError.value = toFetchError(mResult.reason);
			initializing.value = false;
			return;
		}

		const m = mResult.value as Misskey.entities.ChatMessagesRoomTimelineResponse;

		room.value = r;
		memberCount.value = null;
		misskeyApi('chat/rooms/members', { roomId: r.id, limit: 100 }).then(members => {
			// owner は members に含まれない
			memberCount.value = members.length + 1;
		});
		messages.value = m.map(x => normalizeMessage(x));

		if (messages.value.length === LIMIT) {
			canFetchMore.value = true;
		}

		// 初期化途中で別のinitializeが呼ばれた場合は中断
		if (currentInitId !== initializeId.value) {
			console.log('🔍 [DEBUG] Initialize cancelled due to newer request:', currentInitId);
			initializing.value = false;
			return;
		}

		// ストリームインスタンスを取得・保持
		if (!streamInstance.value) {
			streamInstance.value = useStream();
		}

	const channel = streamInstance.value.useChannel('chatRoom', {
		roomId: room.value.id,
	});
	connection.value = channel;
	channel.on('message', onMessage);
	(channel as any).on('update', onUpdate);
	channel.on('deleted', onDeleted);
	channel.on('react', onReact);
	channel.on('unreact', onUnreact);
	channel.on('read', onRead);
	channel.on('typing', onTyping);
	channel.on('typingStop', onTypingStop);
	(channel as any).on('pinned', onPinned);

		console.log('🔍 [DEBUG] Set up chatRoom connection with listeners');
	}

	// visibilitychangeイベントリスナーを追加（重複を避けるため一度削除してから追加）
	window.document.removeEventListener('visibilitychange', onVisibilitychange);
	window.document.addEventListener('visibilitychange', onVisibilitychange);

	// 最終チェック：初期化完了直前でも別のinitializeが呼ばれた場合は中断
	if (currentInitId !== initializeId.value) {
		console.log('🔍 [DEBUG] Initialize cancelled during final step:', currentInitId);
		initializing.value = false;
		return;
	}

	await loadSecretMode();

	// 画面表示時に表示されている全てのメッセージを既読にする
	markAllVisibleMessagesAsRead();
	refreshChatUnread();

	initialized.value = true;
	initializing.value = false;
	console.log('🔍 [DEBUG] Initialize completed successfully:', currentInitId);
}

let isActivated = true;

onActivated(() => {
	isActivated = true;
});

onDeactivated(() => {
	isActivated = false;
});

async function fetchMore() {
	const LIMIT = 30;

	moreFetching.value = true;
	const id = timelineId;

	const newMessages = props.userId ? await misskeyApi('chat/messages/user-timeline', {
		userId: user.value!.id,
		limit: LIMIT,
		pinnedOnly: pinnedOnly.value,
		untilId: messages.value[messages.value.length - 1].id,
	}) : await misskeyApi('chat/messages/room-timeline', {
		roomId: room.value!.id,
		limit: LIMIT,
		pinnedOnly: pinnedOnly.value,
		untilId: messages.value[messages.value.length - 1].id,
	});

	if (id !== timelineId) return;

	messages.value.push(...newMessages.map(x => normalizeMessage(x)));

	canFetchMore.value = newMessages.length === LIMIT;
	moreFetching.value = false;
}

function onMessage(message: Misskey.entities.ChatMessageLite) {
	console.debug('🔍 [DEBUG] onMessage called with message:', message.id);

	// 重複チェック
	if (processedMessageIds.has(message.id)) {
		console.warn('🔍 [DEBUG] Duplicate message received, ignoring:', message.id);
		return;
	}

	// メッセージIDを記録
	processedMessageIds.add(message.id);

	// 古いメッセージIDを削除（メモリリーク防止、最新1000件保持）
	if (processedMessageIds.size > 1000) {
		const idsArray = Array.from(processedMessageIds);
		for (let i = 0; i < 100; i++) {
			processedMessageIds.delete(idsArray[i]);
		}
	}

	sound.playMisskeySfx('chatMessage');

	console.debug('New message:', message);

	// システムメッセージで内緒の会話の状態変更を検出
	const msgWithMeta = message as any; // 型定義の一時的な回避
	if (msgWithMeta.isSystemMessage && msgWithMeta.meta) {
		if (msgWithMeta?.meta?.type === 'secretModeChange') {
			isSecretMessageMode.value = msgWithMeta?.meta?.isSecretMessageMode || false;
		}
	}

	// 絞り込み中は、新しい発言(ピン留めされていない)は並べない。自分が送ったときは通常の表示に戻して見せる
	if (!pinnedOnly.value) {
		messages.value.unshift(normalizeMessage(message));
	} else if (message.fromUserId === $i.id && !message.isSystemMessage) {
		setPinnedOnly(false);
	}

	// TODO: DOM的にバックグラウンドになっていないかどうかも考慮する
	if (message.fromUserId !== $i.id && !window.document.hidden && isActivated && !pinnedOnly.value) {
		console.log('🔍 [DEBUG] Marking message as read:', {
			messageId: message.id,
			fromUserId: message.fromUserId,
			currentUserId: $i.id,
			isActivated,
			documentHidden: window.document.hidden
		});

		connection.value?.send('read', {
			id: message.id,
		});

		// APIで既読状態を更新
		misskeyApi('chat/messages/read', {
			messageId: message.id,
		}).then(() => {
			refreshChatUnread();
		}).catch(err => {
			console.error('🔍 [DEBUG] Failed to mark message as read:', err);
		});
	} else {
		console.log('🔍 [DEBUG] Skipping read mark:', {
			messageId: message.id,
			fromUserId: message.fromUserId,
			currentUserId: $i.id,
			isOwnMessage: message.fromUserId === $i.id,
			documentHidden: window.document.hidden,
			isActivated
		});
	}

	if (message.fromUserId !== $i.id) {
		//notifyNewMessage();
	}
}

function onUpdate(ctx: { messageId: string; meta: Record<string, any> | null }) {
	const message = messages.value.find(m => m.id === ctx.messageId);
	if (message == null) return;
	// 配信には自分の選択が含まれないので、手元のものを残す
	const myChoice = (message as any).meta?.myChoice;
	// 引用も配信には含まれないので、手元のものを残す
	const { replyId, reply } = (message as any).meta ?? {};
	const next = ctx.meta && myChoice != null ? { ...ctx.meta, myChoice } : ctx.meta;
	(message as any).meta = replyId != null ? { ...next, replyId, reply } : next;
}

function onDeleted(id: string) {
	// 重複チェック
	if (processedDeleteIds.has(id)) {
		console.warn('🔍 [DEBUG] Duplicate delete event received, ignoring:', id);
		return;
	}

	// 削除IDを記録
	processedDeleteIds.add(id);

	// 古い削除IDを削除（メモリリーク防止）
	if (processedDeleteIds.size > 1000) {
		const idsArray = Array.from(processedDeleteIds);
		for (let i = 0; i < 100; i++) {
			processedDeleteIds.delete(idsArray[i]);
		}
	}

	const index = messages.value.findIndex(m => m.id === id);
	if (index !== -1) {
		messages.value.splice(index, 1);
	}

	// 消えたメッセージを引用している表示と、選びかけの返信先
	for (const message of messages.value) {
		const meta = (message as any).meta;
		if (meta?.replyId === id) (message as any).meta = { ...meta, reply: { id, deleted: true } };
	}
	if (replyTo.value?.id === id) replyTo.value = null;
}

function onReact(ctx: Parameters<Misskey.Channels['chatUser']['events']['react']>[0] | Parameters<Misskey.Channels['chatRoom']['events']['react']>[0]) {
	// 重複チェック用のユニークID生成
	const reactionId = `${ctx.messageId}-${ctx.reaction}-${ctx.user?.id || 'self'}-react`;

	// 重複チェック
	if (processedReactionIds.has(reactionId)) {
		console.warn('🔍 [DEBUG] Duplicate reaction event received, ignoring:', reactionId);
		return;
	}

	// リアクションIDを記録(外したあとの付け直しを重複扱いしないよう、反対側の記録は消す)
	processedReactionIds.add(reactionId);
	processedReactionIds.delete(`${ctx.messageId}-${ctx.reaction}-${ctx.user?.id || 'self'}-unreact`);

	// 古いリアクションIDを削除（メモリリーク防止）
	if (processedReactionIds.size > 1000) {
		const idsArray = Array.from(processedReactionIds);
		for (let i = 0; i < 100; i++) {
			processedReactionIds.delete(idsArray[i]);
		}
	}

	const message = messages.value.find(m => m.id === ctx.messageId);
	if (message) {
		if (room.value == null) { // 1on1の時はuserは省略される
			message.reactions.push({
				reaction: ctx.reaction,
				user: message.fromUserId === $i.id ? user.value! : $i,
			});
		} else {
			message.reactions.push({
				reaction: ctx.reaction,
				user: ctx.user!,
			});
		}
	}
}

function onUnreact(ctx: Parameters<Misskey.Channels['chatUser']['events']['unreact']>[0] | Parameters<Misskey.Channels['chatRoom']['events']['unreact']>[0]) {
	// 重複チェック用のユニークID生成
	const unreactionId = `${ctx.messageId}-${ctx.reaction}-${ctx.user?.id || 'self'}-unreact`;

	// 重複チェック
	if (processedReactionIds.has(unreactionId)) {
		console.warn('🔍 [DEBUG] Duplicate unreaction event received, ignoring:', unreactionId);
		return;
	}

	// リアクションIDを記録(付け直したあとの取り外しを重複扱いしないよう、反対側の記録は消す)
	processedReactionIds.add(unreactionId);
	processedReactionIds.delete(`${ctx.messageId}-${ctx.reaction}-${ctx.user?.id || 'self'}-react`);

	// 古いリアクションIDを削除（メモリリーク防止）
	if (processedReactionIds.size > 1000) {
		const idsArray = Array.from(processedReactionIds);
		for (let i = 0; i < 100; i++) {
			processedReactionIds.delete(idsArray[i]);
		}
	}

	const message = messages.value.find(m => m.id === ctx.messageId);
	if (message) {
		// 1対1の配信は user を省略する。リアクションできるのは送り主でない側だけなので、そちらとみなす
		const reactorId = ctx.user?.id ?? (message.fromUserId === $i.id ? user.value!.id : $i.id);
		// サーバーは同じ人の同じリアクションをまとめて外す
		message.reactions = message.reactions.filter(r => !(r.reaction === ctx.reaction && r.user.id === reactorId));
	}
}

function onRead(ctx: { messageId: string; readerId: string }) {
	console.log('🔍 [DEBUG] onRead called:', ctx);

	// 重複チェック用のユニークID生成
	const readId = `${ctx.messageId}-${ctx.readerId}-read`;

	// 重複チェック
	if (processedReadIds.has(readId)) {
		console.warn('🔍 [DEBUG] Duplicate read event received, ignoring:', readId);
		return;
	}

	// 既読IDを記録
	processedReadIds.add(readId);

	// 古い既読IDを削除（メモリリーク防止）
	if (processedReadIds.size > 1000) {
		const idsArray = Array.from(processedReadIds);
		for (let i = 0; i < 100; i++) {
			processedReadIds.delete(idsArray[i]);
		}
	}

	const message = messages.value.find(m => m.id === ctx.messageId);
	console.log('🔍 [DEBUG] Found message:', message ? {
		id: message.id,
		reads: message.reads,
		readsLength: message.reads?.length || 0
	} : 'not found');

	if (message && message.reads) {
		// 既読リストに追加（重複チェック）
		if (!message.reads.includes(ctx.readerId)) {
			message.reads.push(ctx.readerId);
			console.log('🔍 [DEBUG] Added reader, new reads:', message.reads);
		} else {
			console.log('🔍 [DEBUG] Reader already exists in reads list');
		}
	}
}

function addTypingUser(typingUser: Misskey.entities.UserLite) {
	console.log('🔍 [DEBUG] addTypingUser called:', typingUser.username);
	// 自分は除外
	if (typingUser.id === $i.id) {
		console.log('🔍 [DEBUG] Skipping own user ID');
		return;
	}

	// 既存のタイマーをクリア
	const existingTimer = typingTimers.get(typingUser.id);
	if (existingTimer) {
		window.clearTimeout(existingTimer);
	}

	// 既に存在する場合は追加しない
	const exists = typingUsers.value.find(u => u.id === typingUser.id);
	if (!exists) {
		typingUsers.value.push(typingUser);
		console.log('🔍 [DEBUG] Added typing user:', typingUser.username);
	}

	// 5秒後に自動的に削除するタイマーを設定
	const timer = window.setTimeout(() => {
		console.log('🔍 [DEBUG] Auto-removing typing user after timeout:', typingUser.username);
		removeTypingUser(typingUser.id);
		typingTimers.delete(typingUser.id);
	}, 5000);

	typingTimers.set(typingUser.id, timer);
}

function removeTypingUser(userId: string) {
	console.log('🔍 [DEBUG] removeTypingUser called:', userId);

	// タイマーをクリア
	const timer = typingTimers.get(userId);
	if (timer) {
		window.clearTimeout(timer);
		typingTimers.delete(userId);
	}

	const index = typingUsers.value.findIndex(u => u.id === userId);
	if (index !== -1) {
		const removedUser = typingUsers.value.splice(index, 1)[0];
		console.log('🔍 [DEBUG] Removed typing user:', removedUser.username);
	} else {
		console.log('🔍 [DEBUG] Typing user not found for removal:', userId);
	}
}

function onTyping(ctx: { userId: string; user?: Misskey.entities.UserLite }) {
	console.log('🔍 [DEBUG] onTyping called:', ctx);
	console.log('🔍 [DEBUG] Current user ID:', $i.id);

	// セキュリティ: 基本的なバリデーション
	if (!ctx.userId || typeof ctx.userId !== 'string') {
		console.warn('🔍 [SECURITY] Invalid userId in typing event');
		return;
	}

	// 自分は除外
	if (ctx.userId === $i.id) {
		console.log('🔍 [DEBUG] Skipping own user ID');
		return;
	}

	let typingUser: Misskey.entities.UserLite | null = null;

	// userオブジェクトが含まれている場合は使用
	if (ctx.user) {
		// セキュリティ: userオブジェクトのIDとctx.userIdの一致確認
		if (ctx.user.id !== ctx.userId) {
			console.warn('🔍 [SECURITY] Mismatched userId and user.id in typing event');
			return;
		}
		typingUser = ctx.user;
		console.log('🔍 [DEBUG] Using provided user object:', typingUser.username);
	} else if (user.value && ctx.userId === user.value.id) { // 1on1チャットの場合は相手ユーザー
		typingUser = user.value;
		console.log('🔍 [DEBUG] Found 1on1 chat partner:', typingUser.username);
	} else { // ルームチャットの場合は過去のメッセージから検索
		const foundMessage = messages.value.find(m => m.fromUserId === ctx.userId);
		if (foundMessage) {
			typingUser = foundMessage.fromUser;
			console.log('🔍 [DEBUG] Found room user from messages:', typingUser.username);
		} else {
			console.warn('🔍 [DEBUG] User not found in messages:', ctx.userId);
		}
	}

	if (typingUser) {
		addTypingUser(typingUser);
	}
}

function onTypingStop(ctx: { userId: string }) {
	console.log('🔍 [DEBUG] onTypingStop called:', ctx);
	console.log('🔍 [DEBUG] Current user ID:', $i.id);

	// セキュリティ: 基本的なバリデーション
	if (!ctx.userId || typeof ctx.userId !== 'string') {
		console.warn('🔍 [SECURITY] Invalid userId in typingStop event');
		return;
	}

	if (ctx.userId !== $i.id) {
		removeTypingUser(ctx.userId);
	}
}

// form コンポーネント用のタイピングハンドラー関数
function handleTyping() {
	console.log('🔍 [DEBUG] handleTyping called from form component');
	if (!connection.value) {
		console.warn('🔍 [DEBUG] No connection available for typing event');
		return;
	}

	// 部屋またはユーザー情報を含めてイベント送信
	const eventData: any = {};
	if (room.value) {
		eventData.roomId = room.value.id;
		console.log('🔍 [DEBUG] Sending room typing event for room:', room.value.id);
	} else if (user.value) {
		// ユーザー対ユーザーチャットでは相手のIDではなく、空のオブジェクトを送信
		// バックエンドで認証済みユーザーIDが自動設定される
		console.log('🔍 [DEBUG] Sending user typing event for user:', user.value.id);
	}

	(connection.value as any).send('typing', eventData);
}

function handleTypingStop() {
	console.log('🔍 [DEBUG] handleTypingStop called from form component');
	if (!connection.value) {
		console.warn('🔍 [DEBUG] No connection available for typingStop event');
		return;
	}

	// 部屋またはユーザー情報を含めてイベント送信
	const eventData: any = {};
	if (room.value) {
		eventData.roomId = room.value.id;
		console.log('🔍 [DEBUG] Sending room typingStop event for room:', room.value.id);
	} else if (user.value) {
		console.log('🔍 [DEBUG] Sending user typingStop event for user:', user.value.id);
	}

	(connection.value as any).send('typingStop', eventData);
}

function onIndicatorClick() {
	showIndicator.value = false;
}

function notifyNewMessage() {
	showIndicator.value = true;
}

function onVisibilitychange() {
	if (window.document.hidden) return;
	// ページが表示状態になった時に未読メッセージを既読にする
	markUnreadMessagesAsRead();
	refreshChatUnread();
}

// props変更を監視してチャットルーム切り替えに対応
watch([() => props.userId, () => props.roomId], ([newUserId, newRoomId], [oldUserId, oldRoomId]) => {
	console.log('🔍 [DEBUG] Props changed:', {
		oldUserId, newUserId,
		oldRoomId, newRoomId,
		shouldReinitialize: (newUserId !== oldUserId) || (newRoomId !== oldRoomId)
	});

	// userIdまたはroomIdが変更された場合、再初期化（デバウンス付き）
	if ((newUserId !== oldUserId) || (newRoomId !== oldRoomId)) {
		console.log('🔍 [DEBUG] Reinitializing due to props change');
		// 短時間での重複初期化を防ぐため、少し遅延させる
		window.setTimeout(() => {
			initialize();
		}, 50);
	}
}, { immediate: false }); // immediate: false で初回マウント時は実行しない

onMounted(() => {
	initialize();
});

onActivated(() => {
	// 既に初期化済みまたは初期化中の場合は、既読処理のみ実行
	if (initialized.value || initializing.value) {
		// ページが再度アクティブになった時は未読メッセージを既読にする
		markUnreadMessagesAsRead();
	} else {
		// 未初期化かつ初期化中でない場合のみinitializeを実行
		initialize();
	}
});

onBeforeUnmount(() => {
	cleanup();
	refreshChatUnread();
});

async function inviteUser() {
	if (room.value == null) return;

	const invitee = await os.selectUser({ includeSelf: false, localOnly: true });
	os.apiWithDialog('chat/rooms/invitations/create', {
		roomId: room.value.id,
		userId: invitee.id,
	});
}

async function leaveRoom() {
	if (room.value == null) return;

	const { canceled } = await os.confirm({
		type: 'warning',
		text: i18n.ts.areYouSure,
	});
	if (canceled) return;

	misskeyApi('chat/rooms/leave', {
		roomId: room.value.id,
	});
	router.push('/chat');
}

function showMenu(ev: PointerEvent) {
	// 見出しを狭くしないため、検索はこのメニューに置く
	const menuItems: MenuItem[] = [
		{ text: i18n.ts.search, icon: 'ti ti-search', action: () => { tab.value = 'search'; } },
	];
	if (user.value) {
		const userId = user.value.id;
		menuItems.push({ text: 'チャットプロフィール', icon: 'ti ti-user-circle', action: () => { router.push('/chat/profile/:userId', { params: { userId } }); } });
	}

	// 内緒の会話トグル
	if ($i.policies?.chatAvailability === 'available') {
		menuItems.push({
			text: isSecretMessageMode.value ? '内緒の会話を無効にする' : '内緒の会話を有効にする',
			icon: isSecretMessageMode.value ? 'ti ti-eye-off' : 'ti ti-eye',
			action: () => {
				toggleSecretMode();
			},
		});

		// セパレーター
		if (room.value || user.value) {
			menuItems.push({ type: 'divider' });
		}
	}

	if (room.value) {
		menuItems.push(
			{ text: i18n.ts._chat.members, icon: 'ti ti-users', action: () => { tab.value = 'members'; } },
			{ text: i18n.ts.info, icon: 'ti ti-info-circle', action: () => { tab.value = 'info'; } },
		);
		if (room.value.ownerId === $i.id) {
			menuItems.push({
				text: i18n.ts._chat.inviteUser,
				icon: 'ti ti-user-plus',
				action: () => {
					inviteUser();
				},
			});
		} else {
			menuItems.push({
				text: i18n.ts._chat.leave,
				icon: 'ti ti-x',
				action: () => {
					leaveRoom();
				},
			});
		}
	}

	os.popupMenu(menuItems, ev.currentTarget ?? ev.target);
}

// URLハッシュからタブを初期化
function getInitialTab(): string {
	const hash = window.location.hash.slice(1); // '#' を除去
	const validTabs = ['chat', 'search', 'members', 'info'];
	return validTabs.includes(hash) ? hash : 'chat';
}

const tab = ref(getInitialTab());

// タブが変更されたらURLハッシュを更新 + 未読フラグクリア
watch(tab, (newTab) => {
	if (newTab !== 'chat') {
		window.location.hash = newTab;
	} else {
		// chatタブに戻ったら未読フラグをクリア
		window.history.pushState('', window.document.title, window.location.pathname + window.location.search);
	}
});

// ブラウザの戻る/進むボタンでハッシュが変更されたときの処理
onMounted(() => {
	const handleHashChange = () => {
		const hash = window.location.hash.slice(1);
		const validTabs = ['chat', 'search', 'members', 'info'];
		if (validTabs.includes(hash)) {
			tab.value = hash;
		} else if (hash === '') {
			tab.value = 'chat';
		}
	};

	window.addEventListener('hashchange', handleHashChange);

	onBeforeUnmount(() => {
		window.removeEventListener('hashchange', handleHashChange);
	});
});

// アプリ内の移動で来たときは前の画面へ。通知などで直接開いて履歴がないときはチャット一覧へ
function goBack() {
	if (window.history.state?.id != null) {
		window.history.back();
	} else {
		router.replaceByPath('/chat');
	}
}

// グループの持ち主と参加者。null は取得前
const roomUsers = ref<Misskey.entities.UserDetailed[] | null>(null);
const onlineCount = computed(() => roomUsers.value?.filter(u => u.onlineStatus === 'online').length ?? 0);

async function fetchRoomUsers() {
	const target = room.value;
	if (target == null || window.document.hidden) return;
	const memberships = await misskeyApi('chat/rooms/members', { roomId: target.id, limit: 100 });
	// owner は members に含まれない。オンライン状態を隠している人は 'unknown' になるので数に入らない
	const ids = [target.ownerId, ...memberships.map(m => m.userId)];
	const users = await misskeyApi('users/show', { userIds: ids });
	if (room.value?.id !== target.id) return;
	roomUsers.value = users.toSorted((a, b) => {
		if (a.id === target.ownerId) return -1;
		if (b.id === target.ownerId) return 1;
		return new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime();
	});
}

let roomUsersTimer: number | null = null;

function startRoomUsers() {
	if (roomUsersTimer != null) return;
	fetchRoomUsers();
	roomUsersTimer = window.setInterval(fetchRoomUsers, 60 * 1000);
}

function stopRoomUsers() {
	if (roomUsersTimer == null) return;
	window.clearInterval(roomUsersTimer);
	roomUsersTimer = null;
}

watch(() => room.value?.id, () => {
	roomUsers.value = null;
	fetchRoomUsers();
});
onMounted(startRoomUsers);
onActivated(startRoomUsers);
onDeactivated(stopRoomUsers);
onBeforeUnmount(stopRoomUsers);

function showRoomUsers(ev: PointerEvent) {
	const ownerId = room.value?.ownerId;
	os.popupMenu([
		{ type: 'label', text: i18n.tsx.onlineUsersCount({ n: onlineCount.value }) },
		...(roomUsers.value ?? []).map(u => ({
			type: 'user' as const,
			user: u,
			onlineIndicator: true,
			prefix: u.id === ownerId ? '👑' : undefined,
			action: () => { router.pushByPath(userPage(u)); },
		})),
	], ev.currentTarget ?? ev.target);
}

const headerActions = computed<PageHeaderItem[]>(() => {
	const actions: PageHeaderItem[] = [];

	if (tab.value !== 'chat') {
		actions.push({ icon: 'ti ti-x', text: i18n.ts.close, handler: () => { tab.value = 'chat'; } });
		return actions;
	}

	// ヘッダーの右に小さく数を置き、押すと一覧を出す。0 人でも入口は残す
	if (room.value != null && roomUsers.value != null) {
		actions.push({
			icon: 'ti ti-users',
			label: { value: i18n.tsx._chat.peopleCount({ n: onlineCount.value }), active: onlineCount.value > 0 },
			text: i18n.tsx.onlineUsersCount({ n: onlineCount.value }),
			handler: showRoomUsers,
		});
	}

	if (room.value != null || user.value != null) {
		actions.push({
			icon: 'ti ti-pin',
			text: pinnedOnly.value ? i18n.ts._chat.showAllMessages : i18n.ts._chat.showPinnedOnly,
			highlighted: pinnedOnly.value,
			handler: () => { setPinnedOnly(!pinnedOnly.value); },
		});
	}

	if ($i.policies?.chatAvailability === 'available') {
		actions.push({
			icon: isSecretMessageMode.value ? 'ti ti-eye-off' : 'ti ti-eye',
			text: isSecretMessageMode.value ? '内緒の会話をやめる' : '内緒の会話にする',
			handler: toggleSecretMode,
		});
	}

	actions.push({ icon: 'ti ti-dots', handler: showMenu });

	return actions;
});

definePage(computed(() => {
	if (initialized.value) {
		if (user.value) {
			return {
				userName: user.value,
				title: user.value.name ?? user.value.username,
				avatar: user.value,
			};
		} else if (room.value) {
			return {
				title: memberCount.value == null ? room.value.name : `${room.value.name} (${memberCount.value})`,
				titleSuffix: memberCount.value == null ? undefined : `(${memberCount.value})`,
				icon: 'ti ti-users',
				avatarUrl: room.value.iconUrl,
			};
		} else {
			return {
				title: i18n.ts.directMessage,
			};
		}
	} else {
		return {
			title: i18n.ts.directMessage,
		};
	}
}));
</script>

<style lang="scss" module>
.transition_x_move,
.transition_x_enterActive,
.transition_x_leaveActive {
	transition: opacity 0.2s cubic-bezier(0,.5,.5,1), transform 0.2s cubic-bezier(0,.5,.5,1) !important;
}
.transition_x_enterFrom,
.transition_x_leaveTo {
	opacity: 0;
	transform: translateY(80px);
}
.transition_x_leaveActive {
	position: absolute;
}

// iOS Safari対応: PageWithHeaderをflex childにし、
// フォームをスクロールコンテナの外に配置するためのラッパー
.chatContainer {
	display: flex;
	flex-direction: column;
	height: 100%;
}

// PageWithHeaderの_pageScrollableReversed (height: 100%)を
// flex childとして動作させるためのオーバーライド
.scrollArea {
	// 中の min-height(100cqh)を、入力欄を除いたこの領域の高さにする。
	// 外側の高さになると、投稿が少ないトークで投稿が画面の上にはみ出す
	container-type: size;
	flex: 1 1 0;
	min-height: 0;
	height: 0;
}

// iOS Safari対応: スクロールコンテナの外に配置するフォーム領域
// MkStickyContainerのsticky footer内ではiOS Safariで背景描画されないため
// universal.vueのXMobileFooterMenuと同じ方式で外側に配置する
.bottomArea {
	padding-bottom: env(safe-area-inset-bottom, 0px);
	flex-shrink: 0;
	position: relative;
	background: var(--MI_THEME-navBg);
	border-top: solid 0.5px var(--MI_THEME-divider);
}

// 下のバーがあるときは、ホームインジケーター分の余白はバー側が持つ
:global(body:has([data-mobile-footer])) .bottomArea {
	padding-bottom: 0;
}

// キーボードが出ている間は、ホームインジケーター分の下余白は要らない
:global(html.keyboard-open) .bottomArea {
	padding-bottom: 0;
}

@media (pointer: coarse) {
	.bottomArea:has(textarea:focus) {
		padding-bottom: 0;
	}
}

.more {
	margin: 0 auto;
}

.noPinned {
	text-align: center;
}

// 絞り込み中だけ、見出しの下に浮かせる
.pinnedBar {
	position: sticky;
	top: calc(var(--MI-stickyTop, 0px) + 8px);
	z-index: 1;
	display: flex;
	justify-content: center;
}

.pinnedBarButton {
	min-height: 44px;
	padding: 0 18px;
	border-radius: 999px;
	border: solid 1px var(--MI_THEME-accent);
	background: var(--MI_THEME-panel);
	font-size: 13px;
}

// typing表示: bottomAreaの上に浮かせる
.typing {
	position: absolute;
	bottom: 100%;
	left: 0;
	right: 0;
	margin: 0 auto;
	width: 100%;
	max-width: 700px;
	padding: 0 var(--MI_SPACER-h, 16px);
	font-size: 0.9em;
	color: var(--MI_THEME-fgTransparentWeak);
	box-sizing: border-box;
}

.user + .user:before {
	content: ', ';
	font-weight: normal;
}

.user:last-of-type:after {
	content: ' ';
}

.new {
	width: 100%;
	padding-bottom: 8px;
	text-align: center;
}

.newButton {
	display: inline-block;
	margin: 0;
	padding: 0 12px;
	line-height: 32px;
	font-size: 12px;
	border-radius: 16px;
}

.newIcon {
	display: inline-block;
	margin-right: 8px;
}

.form {
	margin: 0 auto;
	width: 100%;
	max-width: 700px;
}

.fade-enter-active, .fade-leave-active {
	transition: opacity 0.1s;
}

.fade-enter-from, .fade-leave-to {
	transition: opacity 0.5s;
	opacity: 0;
}

.timeline {
	display: flex;
	flex-direction: column;
	gap: 9px;
}

.dateDivider {
	align-self: center;
	margin: 6px 0;
	padding: 4px 12px;
	border-radius: 12px;
	background: var(--MI_THEME-panel);
	font-size: 11px;
}
</style>
