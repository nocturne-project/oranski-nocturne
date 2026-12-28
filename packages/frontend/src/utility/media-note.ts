/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 添付のメニューから、その添付が付いた投稿を知るための受け渡し
import type { InjectionKey, Ref } from 'vue';
import type * as Misskey from 'misskey-js';

export const mediaNoteKey: InjectionKey<Ref<Misskey.entities.Note>> = Symbol('mediaNote');
