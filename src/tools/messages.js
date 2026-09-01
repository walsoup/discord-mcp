import { getGuild } from '../discord/client.js';
import { resolveChannelId } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const messageTools = [
  {
    name: 'discord_send_message',
    description: 'Send a message to a Discord text or announcement channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: {
          type: 'string',
          description: 'The target channel ID, channel name (#general), or channel mention.'
        },
        content: {
          type: 'string',
          description: 'The text message content.'
        },
        embed: {
          type: 'object',
          description: 'Optional rich embed object.',
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            color: { type: 'number' },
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
            }
          }
        },
        guild_id: {
          type: 'string',
          description: 'Optional guild ID (uses default if omitted).'
        }
      },
      required: ['channel_id', 'content']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);

        if (!channel || !channel.isTextBased()) {
          throw new Error(`Channel "${args.channel_id}" is not a valid text-based channel.`);
        }

        const payload = { content: args.content };
        if (args.embed) payload.embeds = [args.embed];

        const sentMsg = await channel.send(payload);
        return {
          success: true,
          message_id: sentMsg.id,
          channel_id: channel.id,
          channel_name: channel.name,
          created_at: sentMsg.createdAt.toISOString()
        };
      });
    }
  },

  {
    name: 'discord_get_messages',
    description: 'Retrieve recent messages from a channel (supports reading history, authors, attachments, and reactions).',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: {
          type: 'string',
          description: 'The channel ID or name.'
        },
        limit: {
          type: 'number',
          description: 'Number of messages to retrieve (1-100, default 25).'
        },
        before: {
          type: 'string',
          description: 'Optional message ID to fetch messages before (for pagination).'
        },
        guild_id: {
          type: 'string',
          description: 'Optional guild ID.'
        }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);

        if (!channel || !channel.isTextBased()) {
          throw new Error(`Channel "${args.channel_id}" is not a text-based channel.`);
        }

        const limit = Math.min(Math.max(Number(args.limit) || 25, 1), 100);
        const fetchOptions = { limit };
        if (args.before) fetchOptions.before = args.before;

        const messages = await channel.messages.fetch(fetchOptions);
        const formatted = Array.from(messages.values()).reverse().map((msg) => ({
          id: msg.id,
          author: {
            id: msg.author.id,
            username: msg.author.username,
            tag: msg.author.tag,
            bot: msg.author.bot
          },
          content: msg.content,
          embeds: msg.embeds,
          pinned: msg.pinned,
          reactions: msg.reactions.cache.map((r) => ({
            emoji: r.emoji.name,
            count: r.count
          })),
          attachments: msg.attachments.map((a) => ({ url: a.url, name: a.name, size: a.size })),
          created_at: msg.createdAt.toISOString()
        }));

        return {
          channel_id: channel.id,
          channel_name: channel.name,
          count: formatted.length,
          messages: formatted
        };
      });
    }
  },

  {
    name: 'discord_edit_message',
    description: 'Edit a message previously sent by the bot.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        message_id: { type: 'string', description: 'Message ID to edit.' },
        content: { type: 'string', description: 'New content for the message.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'message_id', 'content']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        if (!channel || !channel.isTextBased()) throw new Error('Invalid text channel');

        const message = await channel.messages.fetch(args.message_id);
        const updated = await message.edit(args.content);
        return {
          success: true,
          message_id: updated.id,
          edited_at: updated.editedAt ? updated.editedAt.toISOString() : new Date().toISOString()
        };
      });
    }
  },

  {
    name: 'discord_delete_message',
    description: 'Delete a single message by ID in a channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        message_id: { type: 'string', description: 'Message ID to delete.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'message_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        if (!channel || !channel.isTextBased()) throw new Error('Invalid text channel');

        const message = await channel.messages.fetch(args.message_id);
        await message.delete();
        return { success: true, deleted_message_id: args.message_id };
      });
    }
  },

  {
    name: 'discord_purge_messages',
    description: 'Bulk delete multiple recent messages in a channel (up to 100), with optional user filtering.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        amount: { type: 'number', description: 'Number of messages to delete (1-100).' },
        user_id: { type: 'string', description: 'Optional user ID to only delete messages from this user.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'amount']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        if (!channel || !channel.isTextBased()) throw new Error('Invalid text channel');

        const amount = Math.min(Math.max(Number(args.amount) || 10, 1), 100);
        let messages = await channel.messages.fetch({ limit: amount });

        if (args.user_id) {
          const cleanUser = String(args.user_id).replace(/[<@!>]/g, '').trim();
          messages = messages.filter((m) => m.author.id === cleanUser);
        }

        const deleted = await channel.bulkDelete(messages, true);
        return {
          success: true,
          channel_id: channel.id,
          deleted_count: deleted.size
        };
      });
    }
  },

  {
    name: 'discord_pin_message',
    description: 'Pin a message in a channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        message_id: { type: 'string', description: 'Message ID to pin.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'message_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        const msg = await channel.messages.fetch(args.message_id);
        await msg.pin();
        return { success: true, message_id: msg.id, pinned: true };
      });
    }
  },

  {
    name: 'discord_unpin_message',
    description: 'Unpin a message in a channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        message_id: { type: 'string', description: 'Message ID to unpin.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'message_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        const msg = await channel.messages.fetch(args.message_id);
        await msg.unpin();
        return { success: true, message_id: msg.id, pinned: false };
      });
    }
  },

  {
    name: 'discord_add_reaction',
    description: 'Add an emoji reaction to a message (e.g. 👍, ❤️, or custom emoji name/ID).',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        message_id: { type: 'string', description: 'Message ID.' },
        emoji: { type: 'string', description: 'Unicode emoji (e.g. "👍") or custom emoji string/ID.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'message_id', 'emoji']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        const msg = await channel.messages.fetch(args.message_id);
        await msg.react(args.emoji);
        return { success: true, message_id: msg.id, emoji: args.emoji };
      });
    }
  },

  {
    name: 'discord_remove_reaction',
    description: 'Remove an emoji reaction from a message.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        message_id: { type: 'string', description: 'Message ID.' },
        emoji: { type: 'string', description: 'Emoji to remove.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'message_id', 'emoji']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        const msg = await channel.messages.fetch(args.message_id);
        const reaction = msg.reactions.cache.find((r) => r.emoji.name === args.emoji || r.emoji.id === args.emoji);
        if (reaction) {
          await reaction.remove();
        }
        return { success: true, message_id: msg.id, removed_emoji: args.emoji };
      });
    }
  }
];
