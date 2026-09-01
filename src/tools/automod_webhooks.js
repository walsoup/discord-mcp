import {
  AutoModerationRuleEventType,
  AutoModerationRuleTriggerType,
  AutoModerationActionType
} from 'discord.js';
import { getGuild } from '../discord/client.js';
import { resolveChannelId, resolveRoleId } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const automodWebhookTools = [
  // AutoMod
  {
    name: 'discord_list_automod_rules',
    description: 'List all Discord AutoMod rules configured on the server.',
    inputSchema: {
      type: 'object',
      properties: {
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const rules = await guild.autoModerationRules.fetch();

      const list = Array.from(rules.values()).map((r) => ({
        id: r.id,
        name: r.name,
        enabled: r.enabled,
        event_type: r.eventType,
        trigger_type: r.triggerType,
        keyword_filter: r.triggerMetadata?.keywordFilter || [],
        regex_patterns: r.triggerMetadata?.regexPatterns || [],
        actions: r.actions.map((a) => ({
          type: a.type,
          channel_id: a.metadata?.channelId,
          duration_seconds: a.metadata?.durationSeconds
        }))
      }));

      return { guild_id: guild.id, count: list.length, rules: list };
    }
  },

  {
    name: 'discord_create_automod_rule',
    description: 'Create a new AutoMod rule with keyword filters, regex patterns, or mention limits.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Rule name.' },
        keyword_filter: { type: 'array', items: { type: 'string' }, description: 'List of banned substrings/wildcards (e.g. ["*scam*", "*free nitro*"]).' },
        regex_patterns: { type: 'array', items: { type: 'string' }, description: 'List of regex patterns.' },
        block_message: { type: 'boolean', description: 'Whether to block offending messages (default: true).' },
        alert_channel_id: { type: 'string', description: 'Optional channel ID to send alerts when rule triggers.' },
        timeout_duration_seconds: { type: 'number', description: 'Optional seconds to timeout user when rule triggers (max: 2419200).' },
        exempt_roles: { type: 'array', items: { type: 'string' }, description: 'Exempt role IDs/names.' },
        exempt_channels: { type: 'array', items: { type: 'string' }, description: 'Exempt channel IDs/names.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['name']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);

        const actions = [];
        if (args.block_message !== false) {
          actions.push({ type: AutoModerationActionType.BlockMessage });
        }
        if (args.alert_channel_id) {
          const alertChanId = await resolveChannelId(guild, args.alert_channel_id);
          actions.push({
            type: AutoModerationActionType.SendAlertMessage,
            metadata: { channel: alertChanId }
          });
        }
        if (args.timeout_duration_seconds) {
          actions.push({
            type: AutoModerationActionType.Timeout,
            metadata: { durationSeconds: args.timeout_duration_seconds }
          });
        }

        const exemptRoles = args.exempt_roles
          ? await Promise.all(args.exempt_roles.map((r) => resolveRoleId(guild, r)))
          : undefined;
        const exemptChannels = args.exempt_channels
          ? await Promise.all(args.exempt_channels.map((c) => resolveChannelId(guild, c)))
          : undefined;

        const rule = await guild.autoModerationRules.create({
          name: args.name,
          eventType: AutoModerationRuleEventType.MessageSend,
          triggerType: AutoModerationRuleTriggerType.Keyword,
          triggerMetadata: {
            keywordFilter: args.keyword_filter,
            regexPatterns: args.regex_patterns
          },
          actions,
          enabled: true,
          exemptRoles,
          exemptChannels
        });

        return {
          success: true,
          rule: { id: rule.id, name: rule.name, enabled: rule.enabled }
        };
      });
    }
  },

  {
    name: 'discord_delete_automod_rule',
    description: 'Delete an AutoMod rule by ID.',
    inputSchema: {
      type: 'object',
      properties: {
        rule_id: { type: 'string', description: 'AutoMod rule ID.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['rule_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const rule = await guild.autoModerationRules.fetch(args.rule_id);
        if (!rule) throw new Error(`AutoMod rule "${args.rule_id}" not found.`);

        const name = rule.name;
        await rule.delete();
        return { success: true, deleted_rule_id: args.rule_id, name };
      });
    }
  },

  // Webhooks
  {
    name: 'discord_list_webhooks',
    description: 'List webhooks in the server or for a specific channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Optional channel ID to filter webhooks.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      let webhooks = await guild.fetchWebhooks();

      if (args.channel_id) {
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        webhooks = webhooks.filter((w) => w.channelId === resolvedId);
      }

      const list = Array.from(webhooks.values()).map((w) => ({
        id: w.id,
        name: w.name,
        channel_id: w.channelId,
        url: w.url,
        avatar: w.avatarURL()
      }));

      return { guild_id: guild.id, count: list.length, webhooks: list };
    }
  },

  {
    name: 'discord_create_webhook',
    description: 'Create a webhook in a channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        name: { type: 'string', description: 'Webhook name (e.g. "GitHub Alerts").' },
        avatar: { type: 'string', description: 'Optional image URL for avatar.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'name']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        if (!channel || !channel.createWebhook) throw new Error('Channel cannot create webhooks.');

        const webhook = await channel.createWebhook({
          name: args.name,
          avatar: args.avatar
        });

        return {
          success: true,
          webhook: {
            id: webhook.id,
            name: webhook.name,
            channel_id: webhook.channelId,
            url: webhook.url
          }
        };
      });
    }
  },

  {
    name: 'discord_delete_webhook',
    description: 'Delete a webhook by ID.',
    inputSchema: {
      type: 'object',
      properties: {
        webhook_id: { type: 'string', description: 'Webhook ID to delete.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['webhook_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const webhooks = await guild.fetchWebhooks();
        const webhook = webhooks.get(args.webhook_id);
        if (!webhook) throw new Error(`Webhook "${args.webhook_id}" not found.`);

        const name = webhook.name;
        await webhook.delete();
        return { success: true, deleted_webhook_id: args.webhook_id, name };
      });
    }
  },

  {
    name: 'discord_send_webhook_message',
    description: 'Send a message through a webhook URL with custom username and avatar override.',
    inputSchema: {
      type: 'object',
      properties: {
        webhook_url: { type: 'string', description: 'The Discord webhook URL.' },
        content: { type: 'string', description: 'Message text content.' },
        username: { type: 'string', description: 'Optional display username override.' },
        avatar_url: { type: 'string', description: 'Optional avatar URL override.' }
      },
      required: ['webhook_url', 'content']
    },
    handler: async (args) => {
      const response = await fetch(args.webhook_url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: args.content,
          username: args.username,
          avatar_url: args.avatar_url
        })
      });

      if (!response.ok) {
        throw new Error(`Webhook send failed with HTTP status ${response.status}: ${await response.text()}`);
      }

      return { success: true, status: response.status };
    }
  }
];
