import { getGuild } from '../discord/client.js';
import { resolveMember } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const moderationTools = [
  {
    name: 'discord_list_members',
    description: 'Search and list server members with their roles, joined date, and status.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional username or nickname search query.' },
        limit: { type: 'number', description: 'Max members to return (1-100, default: 50).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 100);

      let members;
      if (args.query) {
        members = await guild.members.search({ query: args.query, limit });
      } else {
        members = await guild.members.fetch({ limit }).catch(() => guild.members.cache);
      }

      const list = Array.from(members.values()).map((m) => ({
        id: m.id,
        username: m.user.username,
        tag: m.user.tag,
        nickname: m.nickname,
        bot: m.user.bot,
        roles: m.roles.cache.filter((r) => r.id !== guild.id).map((r) => ({ id: r.id, name: r.name })),
        joined_at: m.joinedAt ? m.joinedAt.toISOString() : null,
        timeout_until: m.communicationDisabledUntil ? m.communicationDisabledUntil.toISOString() : null
      }));

      return {
        guild_id: guild.id,
        count: list.length,
        members: list
      };
    }
  },

  {
    name: 'discord_get_member',
    description: 'Get full profile of a server member including roles, permissions, voice status, and timeout info.',
    inputSchema: {
      type: 'object',
      properties: {
        member_id: { type: 'string', description: 'User ID, mention, or username.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['member_id']
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const member = await resolveMember(guild, args.member_id);
      if (!member) throw new Error(`Member "${args.member_id}" not found.`);

      return {
        id: member.id,
        username: member.user.username,
        tag: member.user.tag,
        nickname: member.nickname,
        avatar_url: member.displayAvatarURL(),
        bot: member.user.bot,
        joined_at: member.joinedAt ? member.joinedAt.toISOString() : null,
        premium_since: member.premiumSince ? member.premiumSince.toISOString() : null,
        roles: member.roles.cache.map((r) => ({ id: r.id, name: r.name, position: r.position })),
        voice: member.voice.channelId
          ? {
              channel_id: member.voice.channelId,
              channel_name: member.voice.channel?.name,
              mute: member.voice.mute,
              deaf: member.voice.deaf
            }
          : null,
        timeout_until: member.communicationDisabledUntil ? member.communicationDisabledUntil.toISOString() : null
      };
    }
  },

  {
    name: 'discord_set_nickname',
    description: 'Change or reset a server member nickname.',
    inputSchema: {
      type: 'object',
      properties: {
        member_id: { type: 'string', description: 'User ID, mention, or username.' },
        nickname: { type: 'string', description: 'New nickname (leave empty string to reset).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['member_id', 'nickname']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const member = await resolveMember(guild, args.member_id);
        if (!member) throw new Error(`Member "${args.member_id}" not found.`);

        await member.setNickname(args.nickname || null);
        return {
          success: true,
          member_id: member.id,
          nickname: args.nickname || null
        };
      });
    }
  },

  {
    name: 'discord_timeout_member',
    description: 'Timeout (temporarily mute/isolate) a member for a duration in seconds (up to 28 days). Set duration 0 to remove timeout.',
    inputSchema: {
      type: 'object',
      properties: {
        member_id: { type: 'string', description: 'User ID, mention, or username.' },
        duration_seconds: { type: 'number', description: 'Duration in seconds (e.g. 60 for 1m, 3600 for 1h, 86400 for 1d, 0 to clear).' },
        reason: { type: 'string', description: 'Reason for timeout.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['member_id', 'duration_seconds']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const member = await resolveMember(guild, args.member_id);
        if (!member) throw new Error(`Member "${args.member_id}" not found.`);

        const ms = args.duration_seconds > 0 ? args.duration_seconds * 1000 : null;
        await member.timeout(ms, args.reason);

        return {
          success: true,
          member_id: member.id,
          duration_seconds: args.duration_seconds,
          reason: args.reason || null
        };
      });
    }
  },

  {
    name: 'discord_kick_member',
    description: 'Kick a member from the server.',
    inputSchema: {
      type: 'object',
      properties: {
        member_id: { type: 'string', description: 'User ID, mention, or username.' },
        reason: { type: 'string', description: 'Reason for kick.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['member_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const member = await resolveMember(guild, args.member_id);
        if (!member) throw new Error(`Member "${args.member_id}" not found.`);

        const tag = member.user.tag;
        await member.kick(args.reason);
        return {
          success: true,
          kicked_user: tag,
          user_id: member.id,
          reason: args.reason || null
        };
      });
    }
  },

  {
    name: 'discord_ban_member',
    description: 'Ban a member or user from the server with optional message deletion history.',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'string', description: 'User ID or mention.' },
        delete_message_seconds: { type: 'number', description: 'Seconds of message history to purge (0-604800, e.g. 86400 for 1 day).' },
        reason: { type: 'string', description: 'Ban reason.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['user_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const cleanId = String(args.user_id).replace(/[<@!>]/g, '').trim();

        await guild.bans.create(cleanId, {
          deleteMessageSeconds: args.delete_message_seconds || 0,
          reason: args.reason
        });

        return {
          success: true,
          banned_user_id: cleanId,
          reason: args.reason || null
        };
      });
    }
  },

  {
    name: 'discord_unban_member',
    description: 'Unban a previously banned user.',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'string', description: 'User ID to unban.' },
        reason: { type: 'string', description: 'Reason for unban.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['user_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const cleanId = String(args.user_id).replace(/[<@!>]/g, '').trim();
        await guild.bans.remove(cleanId, args.reason);
        return { success: true, unbanned_user_id: cleanId };
      });
    }
  },

  {
    name: 'discord_list_bans',
    description: 'List currently banned users on the server.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max bans to fetch (1-100, default 50).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 100);
      const bans = await guild.bans.fetch({ limit });

      const list = Array.from(bans.values()).map((b) => ({
        user_id: b.user.id,
        username: b.user.username,
        tag: b.user.tag,
        reason: b.reason || null
      }));

      return {
        guild_id: guild.id,
        count: list.length,
        bans: list
      };
    }
  },

  {
    name: 'discord_get_audit_logs',
    description: 'Fetch recent Discord server audit log entries (moderation events, channel/role changes, kicks, bans).',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Number of audit log entries (1-100, default 20).' },
        user_id: { type: 'string', description: 'Optional executor user ID filter.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);

      const options = { limit };
      if (args.user_id) options.user = String(args.user_id).replace(/[<@!>]/g, '').trim();

      const audit = await guild.fetchAuditLogs(options);
      const entries = Array.from(audit.entries.values()).map((entry) => ({
        id: entry.id,
        action: entry.action,
        executor: entry.executor ? { id: entry.executor.id, tag: entry.executor.tag } : null,
        target_id: entry.targetId,
        reason: entry.reason || null,
        created_at: entry.createdAt.toISOString(),
        changes: entry.changes?.map((c) => ({ key: c.key, old: c.old, new: c.new })) || []
      }));

      return {
        guild_id: guild.id,
        count: entries.length,
        entries
      };
    }
  }
];
