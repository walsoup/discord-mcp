import { getGuild, getUser } from '../discord/client.js';
import { resolveMember } from '../discord/resolvers.js';
import { bitfieldToNames } from '../discord/permissions.js';

export const forensicTools = [
  {
    name: 'discord_inspect_user',
    description: 'Perform a deep forensic inspection of a user/member: account age, server join age, alt-risk score, badging/flags, permissions matrix, voice state, booster tier, and timeout history.',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: {
          type: 'string',
          description: 'Discord User ID, mention, or username.'
        },
        guild_id: {
          type: 'string',
          description: 'Optional guild ID (uses default if omitted).'
        }
      },
      required: ['user_id']
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const member = await resolveMember(guild, args.user_id);
      const user = member ? member.user : await getUser(args.user_id);

      const now = Date.now();
      const accountCreatedAt = user.createdAt ? user.createdAt.getTime() : 0;
      const accountAgeDays = Math.floor((now - accountCreatedAt) / (1000 * 60 * 60 * 24));

      let memberData = null;
      if (member) {
        const joinedAt = member.joinedAt ? member.joinedAt.getTime() : 0;
        const joinedAgeDays = Math.floor((now - joinedAt) / (1000 * 60 * 60 * 24));
        const permissions = bitfieldToNames(member.permissions.bitfield);

        // Alt account risk heuristic
        let riskLevel = 'LOW';
        const riskFactors = [];
        if (accountAgeDays < 3) {
          riskLevel = 'CRITICAL';
          riskFactors.push(`Account is only ${accountAgeDays} days old (< 3 days)`);
        } else if (accountAgeDays < 14) {
          riskLevel = 'HIGH';
          riskFactors.push(`Account is young (${accountAgeDays} days old)`);
        }
        if (joinedAgeDays < 1 && member.roles.cache.size <= 1) {
          riskFactors.push('Joined server within the last 24 hours with no assigned roles');
        }

        memberData = {
          nickname: member.nickname,
          joined_at: member.joinedAt ? member.joinedAt.toISOString() : null,
          joined_age_days: joinedAgeDays,
          roles: member.roles.cache
            .filter((r) => r.id !== guild.id)
            .sort((a, b) => b.position - a.position)
            .map((r) => ({ id: r.id, name: r.name, position: r.position, color: r.hexColor })),
          highest_role: {
            id: member.roles.highest.id,
            name: member.roles.highest.name,
            position: member.roles.highest.position
          },
          permissions_summary: {
            is_admin: permissions.includes('Administrator'),
            can_ban: permissions.includes('BanMembers'),
            can_kick: permissions.includes('KickMembers'),
            can_manage_roles: permissions.includes('ManageRoles'),
            can_manage_channels: permissions.includes('ManageChannels'),
            can_mention_everyone: permissions.includes('MentionEveryone'),
            all_permissions: permissions
          },
          voice_state: member.voice.channelId
            ? {
                channel_id: member.voice.channelId,
                channel_name: member.voice.channel?.name,
                server_mute: member.voice.serverMute,
                server_deaf: member.voice.serverDeaf,
                self_mute: member.voice.selfMute,
                self_deaf: member.voice.selfDeaf,
                streaming: member.voice.streaming,
                self_video: member.voice.selfVideo
              }
            : null,
          premium_since: member.premiumSince ? member.premiumSince.toISOString() : null,
          timeout_until: member.communicationDisabledUntil ? member.communicationDisabledUntil.toISOString() : null,
          security_risk_assessment: {
            risk_level: riskLevel,
            risk_factors: riskFactors
          }
        };
      }

      return {
        user_id: user.id,
        username: user.username,
        tag: user.tag,
        global_name: user.globalName || null,
        bot: user.bot,
        system: user.system,
        avatar_url: user.displayAvatarURL({ size: 512 }),
        banner_url: user.bannerURL() || null,
        accent_color: user.hexAccentColor || null,
        created_at: user.createdAt ? user.createdAt.toISOString() : null,
        account_age_days: accountAgeDays,
        public_flags: user.flags ? user.flags.toArray() : [],
        server_membership: memberData
      };
    }
  }
];
