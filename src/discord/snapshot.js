import { ChannelType, OverwriteType } from 'discord.js';
import { getGuild } from './client.js';
import { bitfieldToNames } from './permissions.js';

export function channelTypeToString(type) {
  switch (type) {
    case ChannelType.GuildText: return 'text';
    case ChannelType.GuildVoice: return 'voice';
    case ChannelType.GuildCategory: return 'category';
    case ChannelType.GuildAnnouncement: return 'announcement';
    case ChannelType.AnnouncementThread: return 'announcement_thread';
    case ChannelType.PublicThread: return 'public_thread';
    case ChannelType.PrivateThread: return 'private_thread';
    case ChannelType.GuildStageVoice: return 'stage';
    case ChannelType.GuildForum: return 'forum';
    case ChannelType.GuildMedia: return 'media';
    case ChannelType.DM: return 'dm';
    case ChannelType.GroupDM: return 'group_dm';
    default: return `unknown_${type}`;
  }
}

export function stringToChannelType(str) {
  const s = String(str).toLowerCase().trim();
  switch (s) {
    case 'text':
    case 'guildtext':
    case 'guild_text':
      return ChannelType.GuildText;
    case 'voice':
    case 'guildvoice':
    case 'guild_voice':
      return ChannelType.GuildVoice;
    case 'category':
    case 'guildcategory':
    case 'guild_category':
      return ChannelType.GuildCategory;
    case 'announcement':
    case 'news':
    case 'guildannouncement':
    case 'guild_announcement':
      return ChannelType.GuildAnnouncement;
    case 'stage':
    case 'stagevoice':
    case 'guildstagevoice':
    case 'guild_stage_voice':
      return ChannelType.GuildStageVoice;
    case 'forum':
    case 'guildforum':
    case 'guild_forum':
      return ChannelType.GuildForum;
    case 'media':
    case 'guildmedia':
    case 'guild_media':
      return ChannelType.GuildMedia;
    default:
      return ChannelType.GuildText;
  }
}

export async function getGuildSnapshot(guildId) {
  const guild = await getGuild(guildId);

  const [roles, channels, members] = await Promise.all([
    guild.roles.fetch(),
    guild.channels.fetch(),
    guild.members.fetch({ limit: 100 }).catch(() => guild.members.cache)
  ]);

  const sortedRoles = Array.from(roles.values()).sort((a, b) => b.position - a.position);
  const roleMap = new Map();
  const roleList = sortedRoles.map((r) => {
    const serialized = {
      id: r.id,
      name: r.name,
      position: r.position,
      color: r.hexColor,
      hoist: r.hoist,
      mentionable: r.mentionable,
      permissions: bitfieldToNames(r.permissions.bitfield),
      memberCount: r.members ? r.members.size : 0,
      managed: r.managed
    };
    roleMap.set(r.id, r.name);
    return serialized;
  });

  const categories = [];
  const uncategorizedChannels = [];

  const categoryMap = new Map();
  for (const [, ch] of channels) {
    if (!ch) continue;
    if (ch.type === ChannelType.GuildCategory) {
      categoryMap.set(ch.id, {
        id: ch.id,
        name: ch.name,
        position: ch.position,
        channels: []
      });
    }
  }

  for (const [, ch] of channels) {
    if (!ch || ch.type === ChannelType.GuildCategory) continue;

    const overwrites = [];
    if (ch.permissionOverwrites) {
      for (const [, ow] of ch.permissionOverwrites.cache) {
        const targetName = ow.type === OverwriteType.Role ? roleMap.get(ow.id) || ow.id : `User:${ow.id}`;
        overwrites.push({
          id: ow.id,
          targetName,
          type: ow.type === OverwriteType.Role ? 'role' : 'member',
          allow: bitfieldToNames(ow.allow.bitfield),
          deny: bitfieldToNames(ow.deny.bitfield)
        });
      }
    }

    const channelObj = {
      id: ch.id,
      name: ch.name,
      type: channelTypeToString(ch.type),
      position: ch.position,
      topic: ch.topic || null,
      nsfw: Boolean(ch.nsfw),
      rateLimitPerUser: ch.rateLimitPerUser || 0,
      bitrate: ch.bitrate || null,
      userLimit: ch.userLimit || null,
      permissionOverwrites: overwrites
    };

    if (ch.parentId && categoryMap.has(ch.parentId)) {
      categoryMap.get(ch.parentId).channels.push(channelObj);
    } else {
      uncategorizedChannels.push(channelObj);
    }
  }

  for (const [, cat] of categoryMap) {
    cat.channels.sort((a, b) => a.position - b.position);
    categories.push(cat);
  }
  categories.sort((a, b) => a.position - b.position);
  uncategorizedChannels.sort((a, b) => a.position - b.position);

  return {
    guild: {
      id: guild.id,
      name: guild.name,
      description: guild.description || null,
      memberCount: guild.memberCount,
      features: guild.features,
      iconURL: guild.iconURL(),
      bannerURL: guild.bannerURL(),
      ownerId: guild.ownerId,
      vanityURLCode: guild.vanityURLCode || null,
      rulesChannelId: guild.rulesChannelId || null,
      publicUpdatesChannelId: guild.publicUpdatesChannelId || null,
      afkChannelId: guild.afkChannelId || null,
      afkTimeout: guild.afkTimeout
    },
    roles: roleList,
    categories,
    uncategorizedChannels
  };
}
