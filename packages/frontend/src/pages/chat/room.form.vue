<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	:class="$style.root"
	@dragover.stop="onDragover"
	@drop.stop="onDrop"
>
	<div v-if="replyTo" :class="$style.reply" data-chat-reply-preview>
		<i class="ti ti-arrow-back-up" :class="$style.replyIcon" aria-hidden="true"></i>
		<div :class="$style.replyBody">
			<div :class="$style.replyName">{{ replyTo.fromUserId === $i.id ? i18n.ts._chat.replyingToSelf : i18n.tsx._chat.replyingTo({ name: replyTo.name ?? '' }) }}</div>
			<div :class="$style.replyText">
				<template v-if="replyFallbackText(replyTo) != null">{{ replyFallbackText(replyTo) }}</template>
				<Mfm v-else :text="replyTo.text!" :plain="true" :nowrap="true"/>
			</div>
		</div>
		<MkCustomEmoji v-if="replyTo.kind === 'stamp' && replyTo.emoji != null" :name="replyTo.emoji" :normal="true" :class="$style.replyThumb"/>
		<img v-else-if="replyTo.thumbnailUrl != null" :src="replyTo.thumbnailUrl" alt="" :class="$style.replyThumb"/>
		<button class="_button" :class="$style.replyCancel" :aria-label="i18n.ts._chat.cancelReply" @mousedown.prevent @click="emit('clearReply')"><i class="ti ti-x"></i></button>
	</div>
	<div v-if="file" :class="$style.file" @click="file = null"><i class="ti ti-paperclip"></i> {{ file.name }} <i class="ti ti-x"></i></div>
	<div :class="$style.row">
		<button class="_button" :class="$style.button" :aria-label="panel ? '閉じる' : '追加'" @click="panel = panel ? null : 'plus'"><i :class="panel ? 'ti ti-x' : 'ti ti-plus'"></i></button>
		<button class="_button" :class="$style.button" aria-label="画像" @click="chooseFile"><i class="ti ti-photo"></i></button>
		<div :class="[$style.field, { [$style.secretMode]: props.isSecretMessageMode }]">
			<div :class="$style.input">
				<!-- 欄の高さを決める見えない写し。文字は見た目の大きさ(15px)で組む -->
				<div :class="$style.sizer" aria-hidden="true">{{ (typed || placeholder) + '\u200b' }}</div>
				<textarea
					ref="textareaEl"
					v-model="text"
					rows="1"
					:class="$style.textarea"
					:placeholder="placeholder"
					:readonly="textareaReadOnly"
					@input="onInput"
					@keydown="onKeydown"
					@paste="onPaste"
					@focus="panel = null"
					@click="panel = null"
				></textarea>
			</div>
			<button class="_button" :class="$style.emojiButton" aria-label="絵文字とスタンプ" @click="panel = panel === 'picker' ? null : 'picker'"><i class="ti ti-mood-smile"></i></button>
		</div>
		<!-- mousedown を止めて入力欄のフォーカス(キーボード)を保つ。押せない間のボタンはイベントが起きないので外側で受ける -->
		<span :class="$style.sendArea" @mousedown.prevent>
			<button class="_button" :class="[$style.button, $style.send]" :disabled="!canSend || sending" :title="i18n.ts.send" @click="send">
				<i v-if="!sending" class="ti ti-send"></i><MkLoading v-else :em="true"/>
			</button>
		</span>
	</div>
	<div v-if="panel === 'plus'" :class="$style.plus">
		<button v-for="item in plusItems" :key="item.label" class="_button" :class="$style.plusItem" @click="item.action">
			<span :class="[$style.plusIcon, { [$style.plusWarn]: item.warn }]"><i :class="item.icon"></i></span>
			<span>{{ item.label }}</span>
		</button>
	</div>
	<XPicker v-else-if="panel === 'picker'" @emoji="insertEmoji" @stamp="emoji => sendSpecial({ kind: 'stamp', emoji })"/>
	<XTool v-else-if="panel != null" :kind="panel" @close="panel = null" @send="sendSpecial"/>
	<input ref="fileEl" style="display: none;" type="file" accept="image/*" capture="environment" @change="onChangeFile"/>
	<input ref="uploadEl" style="display: none;" type="file" @change="onChangeFile"/>
</div>
</template>

<script lang="ts" setup>
import { onMounted, watch, ref, shallowRef, computed, nextTick, readonly, onBeforeUnmount } from 'vue';
import * as Misskey from 'misskey-js';
import { throttle } from 'throttle-debounce';
//import insertTextAtCursor from 'insert-text-at-cursor';
import { formatTimeString } from '@/utility/format-time-string.js';
import { chooseDriveFile, selectFile } from '@/utility/drive.js';
import XPicker from './XPicker.vue';
import XTool from './XTool.vue';
import { replyFallbackText } from './reply.js';
import type { ChatReply } from './reply.js';
import { ensureSignin } from '@/i.js';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { miLocalStorage } from '@/local-storage.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { prefer } from '@/preferences.js';
import { Autocomplete } from '@/utility/autocomplete.js';
import { checkDragDataType, getDragData } from '@/drag-and-drop.js';

const props = defineProps<{
	user?: Misskey.entities.UserDetailed | null;
	room?: Misskey.entities.ChatRoom | null;
	isSecretMessageMode?: boolean;
	onTyping?: () => void;
	onTypingStop?: () => void;
	onToggleSecret?: () => void;
	replyTo?: ChatReply | null;
}>();

const emit = defineEmits<{
	(ev: 'clearReply'): void;
}>();

const $i = ensureSignin();

const textareaEl = shallowRef<HTMLTextAreaElement>();
const fileEl = shallowRef<HTMLInputElement>();
const uploadEl = shallowRef<HTMLInputElement>();
const panel = ref<'plus' | 'picker' | 'dice' | 'janken' | 'roulette' | 'poll' | null>(null);
let cleanupKeyboardDetection: (() => void) | null = null;
let recheckKeyboard: (() => void) | null = null;

const text = ref<string>('');
// 変換中は v-model が更新されないので、欄の高さには入力中の値を使う
const typed = ref('');
watch(text, v => { typed.value = v; });
const placeholder = computed(() => props.isSecretMessageMode ? '内緒のメッセージ' : i18n.ts.inputMessageHere);

function onInput() {
	typed.value = textareaEl.value?.value ?? '';
}

const file = ref<Misskey.entities.DriveFile | null>(null);
const sending = ref(false);
const textareaReadOnly = ref(false);
let autocompleteInstance: Autocomplete | null = null;
// connection は props から受け取る
let typingStopTimer: number | null = null;
let isTyping = ref(false);

const canSend = computed(() => (text.value != null && text.value !== '') || file.value != null);

// typing停止状態を送信する関数
function notifyTypingStop() {
	if (props.onTypingStop && isTyping.value) {
		props.onTypingStop();
		isTyping.value = false;
	}
}

// 強制的にtyping停止を送信する関数（送信時などに使用）
function forceNotifyTypingStop() {
	if (props.onTypingStop) {
		props.onTypingStop();
		isTyping.value = false;

		// タイマーもクリア
		if (typingStopTimer) {
			window.clearTimeout(typingStopTimer);
			typingStopTimer = null;
		}
	}
}

// typing状態を送信する関数（3秒間隔でthrottle）
const notifyTyping = throttle(3000, () => {
	// 送信直前に再度textareaが空でないかチェック
	if (!text.value || text.value.trim() === '') {
		return;
	}

	if (props.onTyping) {
		props.onTyping();
		isTyping.value = true;

		// 既存のタイマーをクリア
		if (typingStopTimer) {
			window.clearTimeout(typingStopTimer);
		}

		// 5秒後にtyping停止を送信
		typingStopTimer = window.setTimeout(() => {
			notifyTypingStop();
		}, 5000);
	}
});

function getDraftKey() {
	return props.user ? 'user:' + props.user.id : 'room:' + props.room?.id;
}

watch([text, file], saveDraft);

// テキストが空になった時のtyping停止処理
watch(text, (newText) => {
	// テキストが空になり、かつtyping中の場合
	if (isTyping.value && (!newText || newText.trim() === '')) {
		notifyTypingStop();
	}
});

async function onPaste(ev: ClipboardEvent) {
	if (!ev.clipboardData) return;

	const pastedFileName = 'yyyy-MM-dd HH-mm-ss [{{number}}]';

	const clipboardData = ev.clipboardData;
	const items = clipboardData.items;

	if (items.length === 1) {
		if (items[0].kind === 'file') {
			const pastedFile = items[0].getAsFile();
			if (!pastedFile) return;
			const lio = pastedFile.name.lastIndexOf('.');
			const ext = lio >= 0 ? pastedFile.name.slice(lio) : '';
			const formattedName = formatTimeString(new Date(pastedFile.lastModified), pastedFileName).replace(/{{number}}/g, '1') + ext;
			const renamedFile = new File([pastedFile], formattedName, { type: pastedFile.type });
			os.launchUploader([renamedFile], { multiple: false }).then(driveFiles => {
				file.value = driveFiles[0];
			});
		}
	} else {
		if (items[0].kind === 'file') {
			os.alert({
				type: 'error',
				text: i18n.ts.onlyOneFileCanBeAttached,
			});
		}
	}
}

function onDragover(ev: DragEvent) {
	if (!ev.dataTransfer) return;

	const isFile = ev.dataTransfer.items[0].kind === 'file';
	if (isFile || checkDragDataType(ev, ['driveFiles'])) {
		ev.preventDefault();
		switch (ev.dataTransfer.effectAllowed) {
			case 'all':
			case 'uninitialized':
			case 'copy':
			case 'copyLink':
			case 'copyMove':
				ev.dataTransfer.dropEffect = 'copy';
				break;
			case 'linkMove':
			case 'move':
				ev.dataTransfer.dropEffect = 'move';
				break;
			default:
				ev.dataTransfer.dropEffect = 'none';
				break;
		}
	}
}

function onDrop(ev: DragEvent): void {
	if (!ev.dataTransfer) return;

	// ファイルだったら
	if (ev.dataTransfer.files.length === 1) {
		ev.preventDefault();
		os.launchUploader([Array.from(ev.dataTransfer.files)[0]], { multiple: false });
		return;
	} else if (ev.dataTransfer.files.length > 1) {
		ev.preventDefault();
		os.alert({
			type: 'error',
			text: i18n.ts.onlyOneFileCanBeAttached,
		});
		return;
	}

	//#region ドライブのファイル
	{
		const droppedData = getDragData(ev, 'driveFiles');
		if (droppedData != null) {
			file.value = droppedData[0];
			ev.preventDefault();
		}
	}
	//#endregion
}

function onKeydown(ev: KeyboardEvent) {
	// typing状態を通知（ただし、実際にテキストがある場合のみ）
	if (text.value && text.value.trim() !== '') {
		notifyTyping();
	}

	if (ev.isComposing || ev.key === 'Process' || ev.keyCode === 229) return;
	if (ev.key === 'Enter') {
		if (prefer.s['chat.sendOnEnter']) {
			if (!(ev.ctrlKey || ev.metaKey || ev.shiftKey)) {
				send();
			}
		} else {
			if ((ev.ctrlKey || ev.metaKey)) {
				send();
			}
		}
	}
}

function chooseFile(ev: PointerEvent) {
	selectFile({
		anchorElement: ev.currentTarget ?? ev.target,
		multiple: false,
		label: i18n.ts.selectFile,
	}).then(selectedFile => {
		file.value = selectedFile;
	});
}

function onChangeFile(ev: Event) {
	const input = ev.target as HTMLInputElement;
	if (!input.files?.[0]) return;

	os.launchUploader(Array.from(input.files), { multiple: false }).then(driveFiles => {
		file.value = driveFiles[0];
	});
	input.value = '';
}

const plusItems = computed(() => [
	{ label: 'ファイルをアップロード', icon: 'ti ti-upload', warn: false, action: () => { panel.value = null; uploadEl.value?.click(); } },
	{ label: 'ドライブから選ぶ', icon: 'ti ti-cloud', warn: false, action: () => { panel.value = null; chooseDriveFile({ multiple: false }).then(files => { file.value = files[0]; }); } },
	{ label: 'カメラで撮る', icon: 'ti ti-camera', warn: false, action: () => { panel.value = null; fileEl.value?.click(); } },
	{ label: props.isSecretMessageMode ? '内緒の会話をやめる' : '内緒の会話', icon: 'ti ti-eye-off', warn: true, action: () => { panel.value = null; props.onToggleSecret?.(); } },
	{ label: 'サイコロ', icon: 'ti ti-dice-5', warn: false, action: () => { panel.value = 'dice'; } },
	{ label: 'じゃんけん', icon: 'ti ti-hand-stop', warn: false, action: () => { panel.value = 'janken'; } },
	{ label: 'ルーレット', icon: 'ti ti-wheel', warn: false, action: () => { panel.value = 'roulette'; } },
	{ label: 'アンケート', icon: 'ti ti-chart-bar', warn: false, action: () => { panel.value = 'poll'; } },
]);

async function sendSpecial(params: Record<string, unknown>) {
	if (sending.value) return;
	sending.value = true;
	const replyId = props.replyTo?.id;
	try {
		await os.apiWithErrorDialog('chat/messages/send-special' as any, {
			...params,
			...(props.user ? { toUserId: props.user.id } : { toRoomId: props.room!.id }),
			replyId,
		} as any);
		// スタンプは続けて送れるように、一覧を開いたままにする
		if (params.kind !== 'stamp') panel.value = null;
		clearSentReply(replyId);
	} catch (err) {
		// エラーの表示は apiWithErrorDialog が済ませている
		if ((err as { code?: string }).code === 'NO_SUCH_REPLY_TARGET') emit('clearReply');
		throw err;
	} finally {
		sending.value = false;
		recheckKeyboard?.();
	}
}

function send() {
	if (!canSend.value || sending.value) return;

	forceNotifyTypingStop();

	sending.value = true;
	const replyId = props.replyTo?.id;

	if (props.user) {
		misskeyApi('chat/messages/create-to-user', {
			toUserId: props.user.id,
			text: text.value ? text.value : undefined,
			fileId: file.value ? file.value.id : undefined,
			replyId,
		}).then(message => {
			clear();
			clearSentReply(replyId);
		}).catch(onSendError).then(() => {
			sending.value = false;
		});
	} else if (props.room) {
		misskeyApi('chat/messages/create-to-room', {
			toRoomId: props.room.id,
			text: text.value ? text.value : undefined,
			fileId: file.value ? file.value.id : undefined,
			replyId,
		}).then(message => {
			clear();
			clearSentReply(replyId);
		}).catch(onSendError).then(() => {
			sending.value = false;
		});
	}
}

// 送っている間に別の返信先を選んでいたら、そちらは残す
function clearSentReply(replyId: string | undefined) {
	if (replyId != null && props.replyTo?.id === replyId) emit('clearReply');
}

function onSendError(err: { code?: string }) {
	console.error(err);
	if (err.code === 'NO_SUCH_REPLY_TARGET') {
		emit('clearReply');
		os.alert({ type: 'error', text: i18n.ts._chat.replyTargetGone });
	}
}

function clear() {
	text.value = '';
	file.value = null;
	deleteDraft();

	forceNotifyTypingStop();
}

function saveDraft() {
	const drafts = JSON.parse(miLocalStorage.getItem('chatMessageDrafts') || '{}');

	drafts[getDraftKey()] = {
		updatedAt: new Date(),
		data: {
			text: text.value,
			file: file.value,
		},
	};

	miLocalStorage.setItem('chatMessageDrafts', JSON.stringify(drafts));
}

function deleteDraft() {
	const drafts = JSON.parse(miLocalStorage.getItem('chatMessageDrafts') || '{}');

	delete drafts[getDraftKey()];

	miLocalStorage.setItem('chatMessageDrafts', JSON.stringify(drafts));
}

function focus() {
	if (textareaEl.value) {
		textareaEl.value.focus();
	}
}

function insertEmoji(emoji: string) {
	const pos = textareaEl.value?.selectionStart ?? text.value.length;
	const posEnd = textareaEl.value?.selectionEnd ?? text.value.length;
	text.value = text.value.substring(0, pos) + emoji + text.value.substring(posEnd);
	nextTick(() => textareaEl.value?.setSelectionRange(pos + emoji.length, pos + emoji.length));
}

onMounted(() => {
	if (textareaEl.value != null) {
		autocompleteInstance = new Autocomplete(textareaEl.value, text);
	}

	// 書きかけの投稿を復元
	const draft = JSON.parse(miLocalStorage.getItem('chatMessageDrafts') || '{}')[getDraftKey()];
	if (draft) {
		text.value = draft.data.text;
		file.value = draft.data.file;
	}

	// キーボード表示検出: iOS Safariではキーボード表示時も100dvhが変わらないため
	// visualViewportでキーボード高さを検出し、CSS変数とクラスでレイアウトを調整する
	const vv = window.visualViewport;
	if (vv) {
		const root = window.document.documentElement;
		// 他社製のキーボードや PWA では寸法の判定が効かないことがある。タッチの端末は、入力欄のフォーカス中を基本に隠す
		const touch = window.matchMedia('(pointer: coarse)').matches;
		let fullHeight = 0; // 入力していないときの見えている高さ(画面全体が縮むキーボードの判定に使う)
		let shrunk = false; // このフォーカス中に、縮んだのを一度でも見たか
		const close = () => {
			if (!root.classList.contains('keyboard-open')) return;
			root.classList.remove('keyboard-open');
			root.style.removeProperty('--visible-height');
			window.scrollTo(0, 0); // キーボードに押し上げられた分を戻す
		};
		const isTyping = () => {
			const el = window.document.activeElement;
			return el instanceof HTMLElement && (el.isContentEditable || el.matches('textarea, input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="button"], [type="submit"], [type="color"])'));
		};
		const sync = () => {
			// iOS: innerHeightはlayout viewport(キーボードで変わらない)
			// vv.heightはvisual viewport(キーボードで縮む)
			// 出ているかは高さの縮みだけで見る。iOS は見える範囲を下へずらす(offsetTop が増える)ことがあり、
			// 引いて判定すると外れて、下のバーと余白が補助バーの上に出る。補助バーだけ(約 50px)も出ている扱い
			const height = vv.height * vv.scale;
			// 画面は、見えている範囲の下端までにする。innerHeight からの引き算にしない
			// (innerHeight も一緒に縮むキーボードだと、引く量が 0 になって入力欄が隠れる)
			const visibleBottom = vv.offsetTop + vv.height;
			// iOS は閉じたときに resize が来ない・vv が古いままのことがある。入力中でなければキーボードは出ていない
			const typing = isTyping();
			if (!typing) {
				fullHeight = height;
				shrunk = false;
			}
			const open = typing && Math.max(window.innerHeight, fullHeight) - height > 40;
			if (open) shrunk = true;
			// 縮んだあとに戻ったら、フォーカスを残してキーボードだけ閉じたとみなす
			const dismissed = typing && shrunk && !open;
			root.classList.toggle('keyboard-dismissed', dismissed);
			if (open || (typing && touch && !dismissed)) {
				root.classList.add('keyboard-open');
				root.style.setProperty('--visible-height', `${visibleBottom}px`);
			} else {
				close();
			}
		};
		// 切り替わりの途中は値が古いので、間を置いて確かめ直す。
		// すぐには戻さない(押している最中の部品が動いて、押せなくなる)
		let timers: number[] = [];
		const recheck = () => {
			timers.forEach(id => window.clearTimeout(id));
			timers = [100, 400, 1000].map(ms => window.setTimeout(sync, ms));
		};
		// キーボードや補助バーの高さは遅れて変わり、通知が来ないことがある。入力中は測り続ける
		// (入力していないときは何もしない。閉じる側は上の確かめ直しに任せる)
		const watcher = window.setInterval(() => {
			if (isTyping()) sync();
		}, 250);
		const onVvChange = () => {
			sync();
			recheck();
		};
		const targets: [EventTarget, string[], () => void][] = [
			[vv, ['resize', 'scroll'], onVvChange],
			[window.document, ['focusin', 'focusout', 'visibilitychange'], recheck],
			[window, ['pageshow', 'focus', 'resize', 'orientationchange', 'popstate'], recheck],
		];
		for (const [target, types, fn] of targets) {
			for (const type of types) target.addEventListener(type, fn);
		}
		recheckKeyboard = recheck;
		recheck();
		cleanupKeyboardDetection = () => {
			for (const [target, types, fn] of targets) {
				for (const type of types) target.removeEventListener(type, fn);
			}
			timers.forEach(id => window.clearTimeout(id));
			window.clearInterval(watcher);
			close();
			root.classList.remove('keyboard-dismissed');
		};
	}
});

onBeforeUnmount(() => {
	if (autocompleteInstance) {
		autocompleteInstance.detach();
		autocompleteInstance = null;
	}
	notifyTypingStop();
	if (typingStopTimer) {
		window.clearTimeout(typingStopTimer);
		typingStopTimer = null;
	}
	cleanupKeyboardDetection?.();
});
</script>

<style lang="scss" module>
// スクロールコンテナ外に配置されるため、sticky不要
.root {
	position: relative;
	background: var(--MI_THEME-navBg);
	color: var(--MI_THEME-navFg);
	border-top: solid 0.5px var(--MI_THEME-divider);
}

.row {
	display: flex;
	align-items: flex-end;
	gap: 2px;
	padding: 8px 4px;
}

.button {
	flex: none;
	width: 44px;
	height: 44px;
	font-size: 18px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.sendArea {
	display: flex;
	flex: none;
}

.send {
	color: var(--MI_THEME-accent);

	&:disabled {
		opacity: 0.4;
		pointer-events: none;
	}
}

.field {
	display: flex;
	flex: 1;
	align-items: flex-end;
	min-width: 0;
	min-height: 44px;
	box-sizing: border-box;
	border: solid 1px var(--MI_THEME-divider);
	border-radius: 22px;
	background: var(--MI_THEME-buttonBg);
}

.secretMode {
	border-color: var(--MI_THEME-warn);
}

// 文字の見た目は吹き出しと同じ 15px。欄の font-size は 16px のまま(16px 未満は iOS がフォーカスで拡大する)にして、
// 大きく組んでから scale で縮める
.input {
	--scale: 0.9375; // 15 / 16
	position: relative;
	flex: 1;
	min-width: 0;
}

.sizer {
	visibility: hidden;
	box-sizing: border-box;
	max-height: 140px;
	overflow: hidden;
	padding: 10px 0 10px 14px;
	font-size: 15px;
	line-height: 22px;
	white-space: pre-wrap;
	overflow-wrap: break-word;
}

.textarea {
	position: absolute;
	top: 0;
	left: 0;
	box-sizing: border-box;
	width: calc(100% / var(--scale));
	height: calc(100% / var(--scale));
	transform: scale(var(--scale));
	transform-origin: 0 0;
	margin: 0;
	padding: calc(10px / var(--scale)) 0 calc(10px / var(--scale)) calc(14px / var(--scale));
	border: none;
	outline: none;
	resize: none;
	background: transparent;
	color: var(--MI_THEME-fg);
	font-family: inherit;
	font-size: 16px;
	line-height: calc(22px / var(--scale));
	overflow-wrap: break-word;
}

.emojiButton {
	flex: none;
	width: 44px;
	height: 42px;
	font-size: 18px;
}

// 返信先。入力欄のすぐ上に下から出る
.reply {
	display: flex;
	align-items: center;
	gap: 10px;
	height: 56px;
	padding: 0 4px 0 16px;
	border-bottom: solid 1px var(--MI_THEME-divider);
	background: var(--MI_THEME-panel);
	animation: replyUp 0.24s ease-out;
}

@keyframes replyUp {
	from { transform: translateY(100%); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
	.reply {
		animation: none;
	}
}

.replyIcon {
	flex: none;
	color: var(--MI_THEME-accent);
	font-size: 22px;
}

.replyBody {
	flex: 1;
	min-width: 0;
}

.replyName {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: var(--MI_THEME-accent);
	font-size: 12px;
	font-weight: bold;
	line-height: 16px;
}

.replyText {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	font-size: 13px;
	line-height: 18px;
	opacity: 0.75;
}

.replyThumb {
	flex: none;
	width: 40px !important;
	height: 40px !important;
	border-radius: 14px;
	object-fit: cover;
}

.replyCancel {
	flex: none;
	width: 44px;
	height: 44px;
	font-size: 18px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.file {
	padding: 8px 14px 0;
	cursor: pointer;
}

.plus {
	display: grid;
	grid-template-columns: repeat(4, 1fr);
	gap: 14px 4px;
	padding: 8px 6px 16px;
}

.plusItem {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 6px;
	font-size: 11px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.plusIcon {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 52px;
	height: 52px;
	border-radius: 100%;
	background: var(--MI_THEME-buttonBg);
	font-size: 22px;
}

.plusWarn {
	color: var(--MI_THEME-warn);
}
</style>
