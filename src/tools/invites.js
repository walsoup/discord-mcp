import { getGuild } from '../discord/client.js';
import { resolveChannelId } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const inviteTools = [
  {
    name: 'discord_create_invite',
    description: 'Create an invite link for a channel with custom maxAge, maxUses, temporary membership, and unique link flag.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        max_age_seconds: { type: 'number', description: 'Duration of invite in seconds (0 = never expires, 86400 = 24h, default: 86400).' },
        max_uses: { type: 'number', description: 'Max number of times this invite can be used (0 = unlimited).' },
        temporary: { type: 'boolean', description: 'Grant temporary membership.' },
        unique: { type: 'boolean', description: 'Force create a new unique invite code.' },
        reason: { type: 'string', description: 'Reason for creating invite.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        if (!channel || !channel.createInvite) throw new Error('Channel cannot create invites.');

        const invite = await channel.createInvite({
          maxAge: args.max_age_seconds !== undefined ? args.max_age_seconds : 86400,
          maxUses: args.max_uses || 0,
          temporary: Boolean(args.temporary),
          unique: args.unique !== undefined ? args.unique : true,
          reason: args.reason
        });

        return {
          success: true,
          code: invite.code,
          url: invite.url,
          channel_id: channel.id,
          expires_at: invite.expiresAt ? invite.expiresAt.toISOString() : 'never',
          max_uses: invite.maxUses
        };
      });
    }
  },

  {
    name: 'discord_list_invites',
    description: 'List all active invites for the server with creator and usage statistics.',
    inputSchema: {
      type: 'object',
      properties: {
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const invites = await guild.invites.fetch();

      const list = Array.from(invites.values()).map((inv) => ({
        code: inv.code,
        url: inv.url,
        channel: inv.channel ? { id: inv.channel.id, name: inv.channel.name } : null,
        inviter: inv.inviter ? { id: inv.inviter.id, tag: inv.inviter.tag } : null,
        uses: inv.uses,
        max_uses: inv.maxUses,
        temporary: inv.temporary,
        created_at: inv.createdAt ? inv.createdAt.toISOString() : null,
        expires_at: inv.expiresAt ? inv.expiresAt.toISOString() : 'never'
      }));

      return {
        guild_id: guild.id,
        count: list.length,
        invites: list
      };
    }
  },

  {
    name: 'discord_delete_invite',
    description: 'Revoke and delete an active invite by invite code.',
    inputSchema: {
      type: 'object',
      properties: {
        invite_code: { type: 'string', description: 'The invite code or full URL to delete.' },
        reason: { type: 'string', description: 'Reason for deleting invite.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['invite_code']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const cleanCode = String(args.invite_code).replace(/https?:\/\/discord\.gg\//, '').replace(/https?:\/\/discord\.com\/invite\//, '').trim();

        const invite = await guild.invites.fetch(cleanCode).catch(() => null);
        if (!invite) throw new Error(`Invite with code "${cleanCode}" not found.`);

        await invite.delete(args.reason);
        return { success: true, deleted_invite_code: cleanCode };
      });
    }
  }
];
