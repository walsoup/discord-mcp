import { ChannelType } from 'discord.js';
import { getGuild, listBotGuilds } from '../discord/client.js';
import { getGuildSnapshot, stringToChannelType } from '../discord/snapshot.js';
import { namesToBitfield } from '../discord/permissions.js';
import { resolveCategoryId } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const guildTools = [
  {
    name: 'discord_list_guilds',
    description: 'List all Discord servers/guilds the bot is currently a member of.',
    inputSchema: {
      type: 'object',
      properties: {}
    },
    handler: async () => {
      const guilds = await listBotGuilds();
      return { count: guilds.length, guilds };
    }
  },

  {
    name: 'discord_get_guild_info',
    description: 'Get comprehensive server information (name, description, member count, owner, features, channels, roles).',
    inputSchema: {
      type: 'object',
      properties: {
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const snapshot = await getGuildSnapshot(args.guild_id);
      return snapshot;
    }
  },

  {
    name: 'discord_edit_guild',
    description: 'Update guild server settings (name, description, verification level, vanity URL, AFK settings).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'New guild name.' },
        description: { type: 'string', description: 'New server description.' },
        icon: { type: 'string', description: 'Image URL or base64 data URI for guild icon.' },
        banner: { type: 'string', description: 'Image URL or base64 data URI for guild banner.' },
        splash: { type: 'string', description: 'Image URL or base64 data URI for invite splash.' },
        afk_channel_id: { type: 'string', description: 'AFK voice channel ID.' },
        afk_timeout: { type: 'number', enum: [60, 300, 900, 1800, 3600], description: 'AFK timeout in seconds (60, 300, 900, 1800, 3600).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const updates = {};
        if (args.name) updates.name = args.name;
        if (args.description !== undefined) updates.description = args.description;
        if (args.icon) updates.icon = args.icon;
        if (args.banner) updates.banner = args.banner;
        if (args.splash) updates.splash = args.splash;
        if (args.afk_channel_id) updates.afkChannel = args.afk_channel_id;
        if (args.afk_timeout) updates.afkTimeout = args.afk_timeout;

        const edited = await guild.edit(updates);
        return {
          success: true,
          guild_id: edited.id,
          name: edited.name,
          description: edited.description
        };
      });
    }
  },

  {
    name: 'discord_batch_create_structure',
    description: 'Deploy an entire server architecture in one operation: roles with permissions, categories, and channels.',
    inputSchema: {
      type: 'object',
      properties: {
        roles: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              color: { type: 'string' },
              hoist: { type: 'boolean' },
              permissions: { type: 'array', items: { type: 'string' } }
            },
            required: ['name']
          },
          description: 'Roles to create.'
        },
        categories: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              channels: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    type: { type: 'string', enum: ['text', 'voice', 'announcement', 'forum', 'stage'] },
                    topic: { type: 'string' }
                  },
                  required: ['name']
                }
              }
            },
            required: ['name']
          },
          description: 'Categories and their nested channels to create.'
        },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['categories']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const createdRoles = [];
        const createdCategories = [];

        // Create roles
        if (args.roles && Array.isArray(args.roles)) {
          for (const roleDef of args.roles) {
            const role = await guild.roles.create({
              name: roleDef.name,
              color: roleDef.color,
              hoist: Boolean(roleDef.hoist),
              permissions: roleDef.permissions ? namesToBitfield(roleDef.permissions) : undefined
            });
            createdRoles.push({ id: role.id, name: role.name });
          }
        }

        // Create categories and channels
        for (const catDef of args.categories) {
          const cat = await guild.channels.create({
            name: catDef.name,
            type: ChannelType.GuildCategory
          });

          const createdChans = [];
          if (catDef.channels && Array.isArray(catDef.channels)) {
            for (const chDef of catDef.channels) {
              const ch = await guild.channels.create({
                name: chDef.name,
                type: stringToChannelType(chDef.type || 'text'),
                parent: cat.id,
                topic: chDef.topic
              });
              createdChans.push({ id: ch.id, name: ch.name, type: chDef.type || 'text' });
            }
          }

          createdCategories.push({
            id: cat.id,
            name: cat.name,
            channels: createdChans
          });
        }

        return {
          success: true,
          created_roles: createdRoles,
          created_categories: createdCategories
        };
      });
    }
  }
];
