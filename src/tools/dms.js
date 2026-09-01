import { z } from 'zod';
import { getDiscordClient, getUser, getDMChannel, ensureReady } from '../discord/client.js';
import { opQueue } from '../discord/queue.js';

export const dmTools = [
  {
    name: 'discord_send_dm',
    description: 'Send a direct message (DM) to a Discord user by user ID or username.',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: {
          type: 'string',
          description: 'The recipient Discord user ID or mention (<@123456789>).'
        },
        content: {
          type: 'string',
          description: 'The text message content to send.'
        },
        embed: {
          type: 'object',
          description: 'Optional rich embed object (title, description, color, fields, footer, url).',
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            color: { type: 'number', description: 'RGB integer color (e.g. 0x5865F2 for Blurple).' },
            url: { type: 'string' },
            fields: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  value: { type: 'string' },
                  inline: { type: 'boolean' }
                },
                required: ['name', 'value']
              }
            },
            footer: {
              type: 'object',
              properties: {
                text: { type: 'string' },
                icon_url: { type: 'string' }
              }
            }
          }
        }
      },
      required: ['user_id', 'content']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const { user, dmChannel } = await getDMChannel(args.user_id);
        const payload = { content: args.content };
        if (args.embed) {
          payload.embeds = [args.embed];
        }

        const sentMsg = await dmChannel.send(payload);
        return {
          success: true,
          message_id: sentMsg.id,
          recipient: {
            id: user.id,
            tag: user.tag,
            username: user.username
          },
          created_at: sentMsg.createdAt.toISOString()
        };
      });
    }
  },

  {
    name: 'discord_get_dm_history',
    description: 'Read past direct message history between the bot and a specified user.',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: {
          type: 'string',
          description: 'The Discord user ID or mention.'
        },
        limit: {
          type: 'number',
          description: 'Number of recent messages to retrieve (1-100, default 20).'
        }
      },
      required: ['user_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const { user, dmChannel } = await getDMChannel(args.user_id);
        const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
        const messages = await dmChannel.messages.fetch({ limit });

        const formatted = Array.from(messages.values()).reverse().map((msg) => ({
          id: msg.id,
          author: {
            id: msg.author.id,
            username: msg.author.username,
            tag: msg.author.tag,
            is_bot: msg.author.bot
          },
          content: msg.content,
          embeds: msg.embeds,
          attachments: msg.attachments.map((a) => ({ url: a.url, name: a.name, size: a.size })),
          created_at: msg.createdAt.toISOString()
        }));

        return {
          user: { id: user.id, tag: user.tag, username: user.username },
          count: formatted.length,
          messages: formatted
        };
      });
    }
  },

  {
    name: 'discord_get_user',
    description: 'Fetch detailed Discord user profile (ID, username, avatar, bot flag, created date, banner, accent color).',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: {
          type: 'string',
          description: 'The Discord user ID or mention.'
        }
      },
      required: ['user_id']
    },
    handler: async (args) => {
      const user = await getUser(args.user_id);
      return {
        id: user.id,
        username: user.username,
        discriminator: user.discriminator,
        tag: user.tag,
        global_name: user.globalName || null,
        bot: user.bot,
        system: user.system,
        avatar_url: user.displayAvatarURL({ size: 512 }),
        banner_url: user.bannerURL() || null,
        accent_color: user.hexAccentColor || null,
        created_at: user.createdAt.toISOString()
      };
    }
  }
];
