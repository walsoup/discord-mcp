import { dmTools } from './dms.js';
import { messageTools } from './messages.js';
import { channelTools } from './channels.js';
import { roleTools } from './roles.js';
import { moderationTools } from './moderation.js';
import { threadTools } from './threads.js';
import { voiceTools } from './voice.js';
import { inviteTools } from './invites.js';
import { eventTools } from './events.js';
import { mediaTools } from './media.js';
import { automodWebhookTools } from './automod_webhooks.js';
import { guildTools } from './guild.js';

export const allTools = [
  ...dmTools,
  ...messageTools,
  ...channelTools,
  ...roleTools,
  ...moderationTools,
  ...threadTools,
  ...voiceTools,
  ...inviteTools,
  ...eventTools,
  ...mediaTools,
  ...automodWebhookTools,
  ...guildTools
];

export const toolHandlers = new Map();
for (const tool of allTools) {
  toolHandlers.set(tool.name, tool.handler);
}
