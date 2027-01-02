<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="(message as any).isSystemMessage" :class="[$style.system, { [$style.systemSecret]: (message as any).meta?.isSecretMessageMode }]">
	<span :class="$style.systemText">{{ pinNoticeText(message) ?? ((message as any).meta?.isSecretMessageMode ? '内緒の会話を開始 · 24時間で消えます' : message.text) }}</span>
</div>
<div
	v-else
	:class="[$style.swipeArea, { [$style.swipeable]: canReply, [$style.swiping]: dragging }]"
	:data-chat-message-id="message.id"
	@touchstart="onTouchStart"
	@touchmove="onTouchMove"
	@touchend="onTouchEnd"
	@touchcancel="onTouchCancel"
>
<!-- 要素は出し入れしない(タイムラインの DOM の監視が一番下へ戻してしまう) -->
<span v-show="offset !== 0" :class="[$style.indicator, offset < 0 ? $style.indicatorRight : $style.indicatorLeft]" aria-hidden="true" data-chat-reply-indicator>
	<span v-show="!ready" :class="$style.partial" :style="{ opacity: 0.35 + progress * 0.65, transform: `scale(${0.6 + progress * 0.4})`, '--deg': `${Math.round(progress * 360)}deg` }">
		<span :class="$style.partialInner"><i class="ti ti-arrow-back-up"></i></span>
	</span>
	<span v-show="ready" :class="$style.ready" data-chat-reply-ready>
		<span :class="$style.ring"></span>
		<i class="ti ti-arrow-back-up" :class="$style.readyIcon"></i>
	</span>
</span>
<div :class="[$style.root, { [$style.isMe]: isMe, [$style.isSecret]: isSecretMessage, [$style.grouped]: grouped }]" :style="offset !== 0 ? { transform: `translateX(${offset}px)` } : undefined">
	<div v-if="!isMe" :class="$style.avatarCol">
		<MkAvatar v-if="!grouped && message.fromUser != null" :class="$style.avatar" :user="message.fromUser" :link="true" :preview="false"/>
	</div>
	<div :class="$style.col">
		<MkUserName v-if="!isMe && !grouped && showName && message.fromUser != null" :class="$style.name" :user="message.fromUser"/>
		<XStatusQuote v-if="meta?.statusQuote != null" :quote="meta.statusQuote"/>
		<div v-if="reply != null" :class="$style.quote" data-chat-reply-quote>
			<div :class="$style.quoteBody">
				<b v-if="!reply.deleted" :class="$style.quoteName">{{ reply.fromUserId === $i.id ? i18n.ts._chat.repliedToSelf : reply.name }}</b>
				<span :class="$style.quoteText">
					<template v-if="replyFallbackText(reply) != null">{{ replyFallbackText(reply) }}</template>
					<Mfm v-else :text="reply.text!" :plain="true" :nowrap="true"/>
				</span>
			</div>
			<MkCustomEmoji v-if="reply.kind === 'stamp' && reply.emoji != null" :name="reply.emoji" :normal="true" :class="$style.quoteThumb"/>
			<img v-else-if="reply.thumbnailUrl != null" :src="reply.thumbnailUrl" alt="" :class="$style.quoteThumb"/>
		</div>
		<div :class="$style.line">
			<XCard v-if="card" :message="message" @contextmenu.stop="onContextmenu"/>
			<div v-else-if="isStamp" :class="$style.stamp" @click="onBubbleClick" @contextmenu.stop="onContextmenu">
				<MkCustomEmoji :name="meta!.emoji" :normal="true" :useOriginalSize="true" :class="$style.stampImage"/>
			</div>
			<div v-else :class="[$style.bubble, { [$style.tail]: !grouped, [$style.media]: message.file != null }]" @click="onBubbleClick" @contextmenu.stop="onContextmenu">
				<Mfm
					v-if="message.text"
					class="_selectable"
					:text="message.text"
					:i="$i"
					:nyaize="'respect'"
					:enableEmojiMenu="true"
					:enableEmojiMenuReaction="true"
				/>
				<MkMediaList v-if="message.file" :mediaList="[message.file]" :user="message.fromUser"/>
			</div>
			<div :class="$style.info">
				<i v-if="isPinned" class="ti ti-pin" :class="$style.pinIcon" role="img" :aria-label="i18n.ts._chat.pinnedMessage" data-chat-pinned></i>
				<span v-if="isMe && readCount > 0" :class="$style.read" @click="showReadUsers">{{ inRoom ? `既読 ${readCount}` : '既読' }}</span>
				<span :title="chatDateTime(message.createdAt)">{{ isSearchResult ? chatDateTime(message.createdAt) : chatTime(message.createdAt) }}</span>
			</div>
			<!-- ホバーの無い端末でも必ず開けるように、メニューの入口は常に出す -->
			<button class="_button" :class="$style.menuButton" :title="i18n.ts.menu" :aria-label="i18n.ts.menu" data-chat-message-menu @click="showMenu($event)" @contextmenu.stop.prevent="showMenu($event)"><i class="ti ti-dots"></i></button>
		</div>
		<MkUrlPreview v-for="u in urls" :key="u" :url="u" :class="$style.preview"/>
		<div v-if="reactionGroups.length > 0" :class="$style.reactions">
			<button v-for="r in reactionGroups" :key="r.reaction" data-chat-reaction class="_button" :class="[$style.reaction, { [$style.reactionMy]: r.mine }]" @click="toggleReaction(r)">
				<MkReactionIcon :withTooltip="true" :reaction="r.reaction.replace(/^:(\w+):$/, ':$1@.:')" :noStyle="true" :class="$style.reactionIcon"/>
				<span>{{ r.count }}</span>
			</button>
		</div>
		<div v-if="isSearchResult" :class="$style.links">
			<MkA v-if="'toRoom' in message && message.toRoom != null" :to="`/chat/room/${message.toRoomId}`">{{ message.toRoom.name }}</MkA>
			<MkA v-if="'toUser' in message && message.toUser != null && isMe" :to="`/chat/user/${message.toUserId}`">@{{ message.toUser.username }}</MkA>
		</div>
	</div>
</div>
</div>
</template>

<script lang="ts" setup>
import { computed, provide } from 'vue';
import * as mfm from 'mfm-js';
import * as Misskey from 'misskey-js';
import { url } from '@@/js/config.js';
import { isLink } from '@@/js/is-link.js';
import XCard from './XCard.vue';
import { chatDateTime, chatTime, pinNoticeText } from './chat-util.js';
import { replyFallbackText } from './reply.js';
import XStatusQuote from './XStatusQuote.vue';
import type { ChatReply } from './reply.js';
import { useReplySwipe } from './use-reply-swipe.js';
import type { MenuItem } from '@/types/menu.js';
import type { NormalizedChatMessage } from './room.vue';
import { extractUrlFromMfm } from '@/utility/extract-url-from-mfm.js';
import MkUrlPreview from '@/components/MkUrlPreview.vue';
import { ensureSignin } from '@/i.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import MkMediaList from '@/components/MkMediaList.vue';
import { reactionPicker } from '@/utility/reaction-picker.js';
import * as sound from '@/utility/sound.js';
import MkReactionIcon from '@/components/MkReactionIcon.vue';
import { DI } from '@/di.js';
import { getHTMLElementOrNull } from '@/utility/get-dom-node-or-null.js';

const $i = ensureSignin();

const props = defineProps<{
	message: NormalizedChatMessage | Misskey.entities.ChatMessage;
	isSearchResult?: boolean;
	grouped?: boolean;
	inRoom?: boolean;
	showName?: boolean;
	canReply?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'pin', messageId: string, pinned: boolean): void;
	(ev: 'reply', message: NormalizedChatMessage): void;
}>();

const isMe = computed(() => props.message.fromUserId === $i.id);
const isPinned = computed(() => (props.message as any).isPinned === true);
const meta = computed(() => (props.message as any).meta as Record<string, any> | null | undefined);
const isStamp = computed(() => meta.value?.type === 'stamp');
const card = computed(() => ['dice', 'janken', 'roulette', 'poll'].includes(meta.value?.type));
const urls = computed(() => !card.value && !isStamp.value && props.message.text ? extractUrlFromMfm(mfm.parse(props.message.text)) : []);
const isSecretMessage = computed(() => (props.message as any).expiresAt != null || meta.value?.secret === true);
const reply = computed(() => (meta.value?.reply ?? null) as ChatReply | null);
const canReply = computed(() => props.canReply === true && $i.policies.chatAvailability === 'available');

function startReply() {
	emit('reply', props.message as NormalizedChatMessage);
}

const { offset, dragging, ready, progress, onTouchStart, onTouchMove, onTouchEnd, onTouchCancel } = useReplySwipe({
	enabled: () => canReply.value,
	own: () => isMe.value,
	onReply: startReply,
});

const readCount = computed(() => ((props.message as any).reads ?? []).filter((id: string) => id !== $i.id).length);

const reactionGroups = computed(() => {
	const groups = new Map<string, { reaction: string; count: number; mine: boolean }>();
	for (const record of props.message.reactions as { reaction: string; user?: { id: string } | null }[]) {
		const g = groups.get(record.reaction) ?? { reaction: record.reaction, count: 0, mine: false };
		g.count++;
		if (record.user?.id === $i.id) g.mine = true;
		groups.set(record.reaction, g);
	}
	return [...groups.values()];
});

function sendReaction(reaction: string) {
	if ($i.policies.chatAvailability !== 'available') return;
	sound.playMisskeySfx('reaction');
	misskeyApi('chat/messages/react', { messageId: props.message.id, reaction });
}

provide(DI.mfmEmojiReactCallback, sendReaction);

function toggleReaction(r: { reaction: string; mine: boolean }) {
	if ($i.policies.chatAvailability !== 'available' || isMe.value && !r.mine) return;
	if (r.mine) {
		misskeyApi('chat/messages/unreact', { messageId: props.message.id, reaction: r.reaction });
	} else {
		sendReaction(r.reaction);
	}
}

// 吹き出しを押すとメニュー(iOS は長押しで contextmenu が来ないため)
function onBubbleClick(ev: PointerEvent) {
	const target = ev.target as HTMLElement;
	if (isLink(target) || target.closest('button, a, video, audio')) return;
	// 画像(添付・本文の絵文字)は自分の操作を持つ。スタンプの画像には無いので、メニューを開く
	if (!isStamp.value && target.closest('img')) return;
	if (window.getSelection()?.toString() !== '') return;
	showMenu(ev);
}

function onContextmenu(ev: PointerEvent) {
	if (ev.target && isLink(ev.target as HTMLElement)) return;
	if (window.getSelection()?.toString() !== '') return;
	showMenu(ev, true);
}

async function showReadUsers() {
	const readUsers = await misskeyApi('chat/messages/read-users', { messageId: props.message.id });
	os.alert({
		type: 'info',
		title: i18n.ts.nUsersRead.replace('{n}', readUsers.length.toString()),
		text: readUsers.map(user => `• ${user.name ?? user.username} (@${user.username})`).join('\n'),
	});
}

function showMenu(ev: PointerEvent, contextmenu = false) {
	const menu: MenuItem[] = [];
	const anchor = getHTMLElementOrNull(ev.currentTarget ?? ev.target);

	if (!isMe.value && $i.policies.chatAvailability === 'available') {
		menu.push({
			text: i18n.ts.reaction,
			icon: 'ti ti-mood-plus',
			action: () => {
				if (anchor) reactionPicker.show(anchor, null, sendReaction);
			},
		}, { type: 'divider' });
	}

	if (canReply.value) {
		menu.push({
			text: i18n.ts.reply,
			icon: 'ti ti-arrow-back-up',
			action: startReply,
		});
	}

	menu.push({
		text: i18n.ts.copyContent,
		icon: 'ti ti-copy',
		action: () => { copyToClipboard(props.message.text ?? ''); },
	});

	if (!props.isSearchResult && $i.policies.chatAvailability === 'available') {
		menu.push({
			text: isPinned.value ? i18n.ts._chat.unpinMessage : i18n.ts._chat.pinMessage,
			icon: isPinned.value ? 'ti ti-pinned-off' : 'ti ti-pin',
			action: () => { emit('pin', props.message.id, !isPinned.value); },
		});
	}

	if (isMe.value && $i.policies.chatAvailability === 'available') {
		menu.push({ type: 'divider' }, {
			text: i18n.ts.delete,
			icon: 'ti ti-trash',
			danger: true,
			action: () => { misskeyApi('chat/messages/delete', { messageId: props.message.id }); },
		});
	}

	if (!isMe.value && props.message.fromUser != null) {
		menu.push({ type: 'divider' }, {
			text: i18n.ts.reportAbuse,
			icon: 'ti ti-exclamation-circle',
			action: async () => {
				const localUrl = `${url}/chat/messages/${props.message.id}`;
				const { dispose } = await os.popupAsyncWithDialog(import('@/components/MkAbuseReportWindow.vue').then(x => x.default), {
					user: props.message.fromUser!,
					initialComment: `${localUrl}\n-----\n`,
				}, {
					closed: () => dispose(),
				});
			},
		});
	}

	if (contextmenu) {
		os.contextMenu(menu, ev);
	} else {
		os.popupMenu(menu, anchor);
	}
}
</script>

<style lang="scss" module>
.system {
	display: flex;
	justify-content: center;
	margin: 6px 0;
}

.systemText {
	font-size: 11px;
	padding: 4px 12px;
	border-radius: 12px;
	background: var(--MI_THEME-panel);
	opacity: 0.9;
}

.systemSecret .systemText {
	color: var(--MI_THEME-warn);
	background: color-mix(in srgb, var(--MI_THEME-warn) 14%, var(--MI_THEME-bg));
}

// 引いて返信(案A)。行が指についてきて、空いた側に丸い返信アイコンが出る
.swipeArea {
	position: relative;
}

// 縦のスクロールはブラウザに任せ、横の動きはこちらで受ける
.swipeable {
	touch-action: pan-y;

	> .root {
		transition: transform 0.34s cubic-bezier(0.2, 0.9, 0.3, 1.4);
	}
}

.swiping {
	// 引いている間に、画面の外へ出た分で横スクロールしないようにする
	overflow-x: clip;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;

	> .root {
		transition: none;
	}
}

.indicator {
	position: absolute;
	top: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 40px;
	height: 40px;
	margin-top: -20px;
	pointer-events: none;
}

.indicatorRight {
	right: 14px;
}

.indicatorLeft {
	left: 14px;
}

.partial {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 36px;
	height: 36px;
	border-radius: 100%;
	background: conic-gradient(var(--MI_THEME-accent) var(--deg), var(--MI_THEME-divider) 0);
}

.partialInner {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 31px;
	height: 31px;
	border-radius: 100%;
	background: var(--MI_THEME-panel);
	font-size: 18px;
}

.ready {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 40px;
	height: 40px;
	border-radius: 100%;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-size: 22px;
	animation: replyPop 0.42s ease-out;
}

.readyIcon {
	animation: replyTurn 0.36s ease-out;
}

.ring {
	position: absolute;
	inset: 0;
	border: solid 3px var(--MI_THEME-accent);
	border-radius: 100%;
	animation: replyRing 0.5s ease-out both;
}

@keyframes replyPop {
	0% { transform: scale(0.55); }
	55% { transform: scale(1.35); }
	80% { transform: scale(0.92); }
	100% { transform: scale(1); }
}

@keyframes replyRing {
	from { transform: scale(1); opacity: 0.9; }
	to { transform: scale(2.1); opacity: 0; }
}

@keyframes replyTurn {
	0% { transform: rotate(45deg) scale(0.6); }
	55% { transform: rotate(-14deg) scale(1.12); }
	100% { transform: rotate(0) scale(1); }
}

@media (prefers-reduced-motion: reduce) {
	.swipeable > .root {
		transition: none;
	}

	.ready,
	.readyIcon,
	.ring {
		animation: none;
	}

	.ring {
		display: none;
	}
}

.quote {
	display: flex;
	align-items: center;
	gap: 8px;
	box-sizing: border-box;
	max-width: min(240px, 100%);
	padding: 5px 10px;
	border-left: solid 3px var(--MI_THEME-accent);
	border-radius: 10px;
	background: var(--MI_THEME-panel);
	font-size: 12px;
	line-height: 16px;
}

.quoteBody {
	display: flex;
	flex-direction: column;
	min-width: 0;
}

.quoteName {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: var(--MI_THEME-accent);
}

.quoteText {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	opacity: 0.75;
}

.quoteThumb {
	flex: none;
	width: 32px !important;
	height: 32px !important;
	border-radius: 8px;
	object-fit: cover;
}

.root {
	--bubbleBg: var(--MI_THEME-panel);
	--bubbleFg: var(--MI_THEME-fg);
	display: flex;
	gap: 9px;
	align-items: flex-start;
	text-align: left;
}

.isMe {
	--bubbleBg: var(--MI_THEME-accent);
	--bubbleFg: var(--MI_THEME-fgOnAccent);
	justify-content: flex-end;
}

// 内緒の会話は背景色で見分ける
.isSecret {
	--bubbleBg: color-mix(in srgb, var(--MI_THEME-warn) 22%, var(--MI_THEME-bg));
	--bubbleFg: var(--MI_THEME-fg);
}

.avatarCol {
	width: 34px;
	flex: none;
}

.avatar {
	width: 34px;
	height: 34px;
}

.col {
	display: flex;
	flex-direction: column;
	gap: 4px;
	min-width: 0;
	align-items: flex-start;
	max-width: calc(100% - 20px);
}

.isMe .col {
	align-items: flex-end;
}

.name {
	font-size: 11.5px;
	opacity: 0.75;
}

.line {
	display: flex;
	align-items: flex-end;
	gap: 4px;
	max-width: 100%;

	> :first-child {
		min-width: 0;
	}
}

.isMe .line {
	flex-direction: row-reverse;
}

// 相手の発言は「…」が行の右端になる。押す領域が画面の外へ出ないように余白を残す
.root:not(.isMe) .line {
	box-sizing: border-box;
	padding-right: 14px;
}

.bubble {
	position: relative;
	min-width: 0;
	max-width: 240px;
	padding: 8px 13px;
	border-radius: 18px;
	background: var(--bubbleBg);
	color: var(--bubbleFg);
	font-size: 15px;
	line-height: 1.45;
	overflow-wrap: anywhere;
	cursor: pointer;

	:global(a) {
		color: inherit;
		text-decoration: underline;
	}
}

.tail::before {
	content: '';
	position: absolute;
	top: 0;
	left: -6px;
	width: 20px;
	height: 14px;
	background: var(--bubbleBg);
	clip-path: path('M20 1C13 2 6 2 0 0C1 6 4 10 9 13Z');
}

.isMe .tail::before {
	left: auto;
	right: -6px;
	clip-path: path('M0 1C7 2 14 2 20 0C19 6 16 10 11 13Z');
}

.media {
	width: 240px;
}

.stamp {
	cursor: pointer;
}

.stampImage {
	display: block;
	height: 120px !important;
	max-width: 200px;
	object-fit: contain;
}

.pinIcon {
	color: var(--MI_THEME-accent);
	font-size: 12px;
}

.info {
	display: flex;
	flex: none;
	flex-direction: column;
	align-items: flex-start;
	font-size: 10.5px;
	line-height: 1.35;

	// opacity を親に付けると重なりの層ができ、.read が「…」の押す領域の下に隠れる
	> span {
		opacity: 0.7;
	}
}

.isMe .info {
	align-items: flex-end;
}

// 「…」の押す領域と近いので、既読は上に置いて押せるままにする
.read {
	position: relative;
	z-index: 2;
	cursor: pointer;
}

// 時刻をはさんで吹き出しの反対側、時刻の行と同じ高さに置く。見た目は小さいまま、押す領域 44x44 は外側へ広げる
.menuButton {
	position: relative;
	z-index: 1;
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 16px;
	height: 14px;
	font-size: 14px;
	opacity: 0.55;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;

	&::after {
		content: '';
		position: absolute;
		bottom: -4px;
		left: -4px; // 時刻との隙間まで使う。0 だと長い受信メッセージで 390px 幅の外へはみ出す
		width: 44px;
		height: 44px;
	}

	&:hover,
	&:focus-visible {
		opacity: 1;
	}
}

.isMe .menuButton::after {
	left: auto;
	right: 0;
}

.preview {
	width: 260px;
	max-width: 100%;
	font-size: 80%;
}

.reactions {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.reaction {
	display: flex;
	align-items: center;
	gap: 6px;
	height: 30px;
	padding: 0 9px;
	border-radius: 6px;
	border: solid 1px transparent;
	background: var(--MI_THEME-buttonBg);
	font-size: 13px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.reactionMy {
	border-color: var(--MI_THEME-accent);
}

.reactionIcon {
	// noStyle の「height: auto !important」に勝たせる。効かないと大きい絵文字が枠からはみ出す
	height: 18px !important;
	max-width: 54px;
	object-fit: contain;
	font-size: 18px;
}

.links {
	font-size: 80%;
}
</style>
