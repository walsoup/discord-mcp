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
import { forensicTools } from './forensics.js';
import { defenseTools } from './defense.js';
import { pollTools } from './polls.js';
import { forumTools } from './forums.js';
import { stageTools } from './stage.js';
import { analyticTools } from './analytics.js';
import { onboardingTools } from './onboarding.js';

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
  ...guildTools,
  ...forensicTools,
  ...defenseTools,
  ...pollTools,
  ...forumTools,
  ...stageTools,
  ...analyticTools,
  ...onboardingTools
];

export const toolHandlers = new Map();
for (const tool of allTools) {
  toolHandlers.set(tool.name, tool.handler);
}
