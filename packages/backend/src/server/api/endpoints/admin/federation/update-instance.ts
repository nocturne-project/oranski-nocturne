/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import type { InstancesRepository } from '@/models/_.js';
import { UtilityService } from '@/core/UtilityService.js';
import { DI } from '@/di-symbols.js';
import { findModerationTextProblem } from 'misskey-js';
import { ApiError } from '@/server/api/error.js';
import { FederatedInstanceService } from '@/core/FederatedInstanceService.js';
import { ModerationLogService } from '@/core/ModerationLogService.js';

export const meta = {
	tags: ['admin'],

	requireCredential: true,
	requireModerator: true,
	kind: 'write:admin:federation',

	errors: {
		invalidModerationText: {
			message: 'The text is blank, too short, or only repeated characters. Write it properly, or send an empty string to erase it.',
			code: 'INVALID_MODERATION_TEXT',
			id: '6e0a3f0e-5a1c-4a57-9a0e-2a4f3a8d1c04',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		host: { type: 'string' },
		isSuspended: { type: 'boolean' },
		moderationNote: { type: 'string' },
	},
	required: ['host'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.instancesRepository)
		private instancesRepository: InstancesRepository,

		private utilityService: UtilityService,
		private federatedInstanceService: FederatedInstanceService,
		private moderationLogService: ModerationLogService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const instance = await this.instancesRepository.findOneBy({ host: this.utilityService.toPuny(ps.host) });

			if (instance == null) {
				throw new Error('instance not found');
			}

			// 変えていない値(過去の登録)は、そのまま通す
			if (ps.moderationNote != null && ps.moderationNote !== instance.moderationNote && findModerationTextProblem(ps.moderationNote) != null) {
				throw new ApiError(meta.errors.invalidModerationText);
			}

			const isSuspendedBefore = instance.suspensionState !== 'none';
			let suspensionState: undefined | 'manuallySuspended' | 'none';

			if (ps.isSuspended != null && isSuspendedBefore !== ps.isSuspended) {
				suspensionState = ps.isSuspended ? 'manuallySuspended' : 'none';
			}

			await this.federatedInstanceService.update(instance.id, {
				suspensionState,
				moderationNote: ps.moderationNote,
			});

			if (ps.isSuspended != null && isSuspendedBefore !== ps.isSuspended) {
				if (ps.isSuspended) {
					this.moderationLogService.log(me, 'suspendRemoteInstance', {
						id: instance.id,
						host: instance.host,
					});
				} else {
					this.moderationLogService.log(me, 'unsuspendRemoteInstance', {
						id: instance.id,
						host: instance.host,
					});
				}
			}

			if (ps.moderationNote != null && instance.moderationNote !== ps.moderationNote) {
				this.moderationLogService.log(me, 'updateRemoteInstanceNote', {
					id: instance.id,
					host: instance.host,
					before: instance.moderationNote,
					after: ps.moderationNote,
				});
			}
		});
	}
}
