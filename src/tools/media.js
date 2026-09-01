import { getGuild } from '../discord/client.js';
import { resolveRoleId } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const mediaTools = [
  // Emojis
  {
    name: 'discord_list_emojis',
    description: 'List all custom emojis in the server.',
    inputSchema: {
      type: 'object',
      properties: {
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const emojis = await guild.emojis.fetch();

      const list = Array.from(emojis.values()).map((e) => ({
        id: e.id,
        name: e.name,
        animated: e.animated,
        url: e.imageURL(),
        roles: e.roles.cache.map((r) => r.name)
      }));

      return { guild_id: guild.id, count: list.length, emojis: list };
    }
  },

  {
    name: 'discord_create_emoji',
    description: 'Create a new custom emoji from an image URL or base64 data URI.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name of the emoji (alphanumeric and underscores only).' },
        image: { type: 'string', description: 'HTTP image URL or base64 data URI.' },
        roles: { type: 'array', items: { type: 'string' }, description: 'Optional role IDs/names allowed to use this emoji.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['name', 'image']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedRoles = args.roles
          ? await Promise.all(args.roles.map((r) => resolveRoleId(guild, r)))
          : undefined;

        const emoji = await guild.emojis.create({
          attachment: args.image,
          name: args.name,
          roles: resolvedRoles
        });

        return {
          success: true,
          emoji: { id: emoji.id, name: emoji.name, url: emoji.imageURL() }
        };
      });
    }
  },

  {
    name: 'discord_delete_emoji',
    description: 'Delete a custom emoji by ID or name.',
    inputSchema: {
      type: 'object',
      properties: {
        emoji_id: { type: 'string', description: 'Emoji ID or emoji name.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['emoji_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const emojis = await guild.emojis.fetch();
        const emoji = emojis.find((e) => e.id === args.emoji_id || e.name.toLowerCase() === args.emoji_id.toLowerCase());
        if (!emoji) throw new Error(`Emoji "${args.emoji_id}" not found.`);

        const name = emoji.name;
        await emoji.delete();
        return { success: true, deleted_emoji: name };
      });
    }
  },

  // Stickers
  {
    name: 'discord_list_stickers',
    description: 'List all custom stickers in the server.',
    inputSchema: {
      type: 'object',
      properties: {
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const stickers = await guild.stickers.fetch();

      const list = Array.from(stickers.values()).map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        tags: s.tags,
        url: s.url
      }));

      return { guild_id: guild.id, count: list.length, stickers: list };
    }
  },

  {
    name: 'discord_delete_sticker',
    description: 'Delete a custom sticker by ID.',
    inputSchema: {
      type: 'object',
      properties: {
        sticker_id: { type: 'string', description: 'Sticker ID.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['sticker_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const sticker = await guild.stickers.fetch(args.sticker_id);
        if (!sticker) throw new Error(`Sticker "${args.sticker_id}" not found.`);

        const name = sticker.name;
        await sticker.delete();
        return { success: true, deleted_sticker: name };
      });
    }
  },

  // Soundboard
  {
    name: 'discord_list_soundboard_sounds',
    description: 'List all custom soundboard sounds on the server.',
    inputSchema: {
      type: 'object',
      properties: {
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      if (!guild.soundboardSounds) {
        return { guild_id: guild.id, count: 0, sounds: [] };
      }
      const sounds = await guild.soundboardSounds.fetch().catch(() => new Map());
      const list = Array.from(sounds.values()).map((s) => ({
        id: s.id,
        name: s.name,
        volume: s.volume,
        emoji: s.emoji ? s.emoji.name : null,
        sound_url: s.soundURL ? s.soundURL() : null
      }));
      return { guild_id: guild.id, count: list.length, sounds: list };
    }
  }
];
