<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps">
	<div :class="$style.iconArea">
		<button v-if="isOwner" type="button" class="_button" :class="$style.iconButton" :aria-label="i18n.ts._chat.changeRoomIcon" @click="showIconMenu">
			<MkChatRoomIcon :room="room" :class="$style.icon"/>
			<span :class="$style.badge"><i class="ti ti-camera"></i></span>
		</button>
		<MkChatRoomIcon v-else :room="room" :class="$style.icon"/>
	</div>

	<MkInput v-model="name_" :disabled="!isOwner">
		<template #label>{{ i18n.ts.name }}</template>
	</MkInput>

	<MkTextarea v-model="description_" :disabled="!isOwner">
		<template #label>{{ i18n.ts.description }}</template>
	</MkTextarea>

	<MkButton v-if="isOwner" primary @click="save">{{ i18n.ts.save }}</MkButton>

	<hr>

	<MkButton v-if="isOwner || ($i.isAdmin || $i.isModerator)" danger @click="del">{{ i18n.ts._chat.deleteRoom }}</MkButton>

	<MkSwitch v-if="!isOwner" v-model="isMuted">
		<template #label>{{ i18n.ts._chat.muteThisRoom }}</template>
	</MkSwitch>
</div>
</template>

<script lang="ts" setup>
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { ensureSignin } from '@/i.js';
import MkInput from '@/components/MkInput.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkChatRoomIcon from '@/components/MkChatRoomIcon.vue';
import { uploadFile } from '@/utility/drive.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { useRouter } from '@/router.js';

const router = useRouter();
const $i = ensureSignin();

const props = defineProps<{
	room: Misskey.entities.ChatRoom;
}>();

const emit = defineEmits<{
	(ev: 'updated', room: Misskey.entities.ChatRoom): void;
}>();

const isOwner = computed(() => {
	return props.room.ownerId === $i.id;
});

const name_ = ref(props.room.name);
const description_ = ref(props.room.description);

async function save() {
	const updated = await os.apiWithDialog('chat/rooms/update', {
		roomId: props.room.id,
		name: name_.value,
		description: description_.value,
	});
	emit('updated', { ...props.room, ...updated });
}

function showIconMenu(ev: PointerEvent) {
	os.popupMenu([
		{ text: i18n.ts._chat.chooseRoomIcon, icon: 'ti ti-photo', action: chooseIcon },
		...(props.room.iconUrl ? [{ text: i18n.ts._chat.removeRoomIcon, icon: 'ti ti-trash', danger: true, action: removeIcon }] : []),
	], ev.currentTarget ?? ev.target);
}

async function chooseIcon() {
	const [file] = await os.chooseFileFromPc({ multiple: false });
	if (file == null) return;
	const { dispose } = os.popup(defineAsyncComponent(() => import('@/components/MkChatRoomIconCropDialog.vue')), {
		file,
	}, {
		ok: (cropped: Blob) => setIcon(cropped),
		closed: () => dispose(),
	});
}

async function setIcon(image: Blob) {
	const done = os.waiting();
	let driveFile: Misskey.entities.DriveFile;
	try {
		// 失敗の理由は uploadFile が表示する
		driveFile = await uploadFile(image, { name: `chat-room-icon-${props.room.id}.png` }).filePromise;
	} catch {
		return;
	} finally {
		done();
	}
	await updateIcon(driveFile.id);
}

async function removeIcon() {
	await updateIcon(null);
}

async function updateIcon(iconId: string | null) {
	const updated = await os.promiseDialog(misskeyApi('chat/rooms/update', {
		roomId: props.room.id,
		iconId,
	}));
	emit('updated', { ...props.room, ...updated });
}

async function del() {
	const { canceled } = await os.confirm({
		type: 'warning',
		text: i18n.tsx.deleteAreYouSure({ x: name_.value }),
	});
	if (canceled) return;

	await os.apiWithDialog('chat/rooms/delete', {
		roomId: props.room.id,
	});
	router.push('/chat');
}

const isMuted = ref(props.room.isMuted ?? false);

watch(isMuted, async () => {
	await os.apiWithDialog('chat/rooms/mute', {
		roomId: props.room.id,
		mute: isMuted.value,
	});
});
</script>

<style lang="scss" module>
.iconArea {
	display: flex;
	justify-content: center;
}

.iconButton {
	position: relative;
	border-radius: 100%;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.icon {
	width: 112px;
	height: 112px;
	font-size: 48px;
}

.badge {
	position: absolute;
	right: 0;
	bottom: 2px;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 36px;
	height: 36px;
	border-radius: 100%;
	font-size: 20px;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	box-shadow: 0 0 0 3px var(--MI_THEME-bg);
}

.membership {
	display: flex;
}

.membershipBody {
	flex: 1;
	min-width: 0;
	margin-right: 8px;

	&:hover {
		text-decoration: none;
	}
}
</style>
