<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- ふりかえりの画面(入口・共有など)の共通の外枠。画面案の暗い色でそろえる -->
<template>
<div :class="$style.root">
	<div :class="$style.body"><slot></slot></div>
</div>
</template>

<style lang="scss" module>
.root {
	display: flex;
	justify-content: center;
	min-height: 100%;
	padding: 16px;
	box-sizing: border-box;
}

.body {
	display: flex;
	flex-direction: column;
	gap: 16px;
	width: 100%;
	max-width: 390px;
	height: max-content;
	margin: auto 0;
	padding: 24px 20px;
	box-sizing: border-box;
	border-radius: 24px;
	background: #1f1d26;
	color: #e8e1f1;
}
</style>
