import { ChannelType } from 'discord.js';

export async function resolveRoleId(guild, roleIdentifier) {
  if (!roleIdentifier) return null;
  const cleaned = String(roleIdentifier).trim();

  if (cleaned === '@everyone' || cleaned === guild.id) {
    return guild.id;
  }

  if (/^\d{17,20}$/.test(cleaned)) {
    return cleaned;
  }

  const roles = await guild.roles.fetch();
  const matched = roles.find(
    (r) => r.name.toLowerCase() === cleaned.toLowerCase() || r.name.toLowerCase() === cleaned.replace(/^@/, '').toLowerCase()
  );

  return matched ? String(matched.id) : cleaned;
}

export async function resolveCategoryId(guild, categoryIdentifier) {
  if (!categoryIdentifier) return null;
  const cleaned = String(categoryIdentifier).trim();

  if (/^\d{17,20}$/.test(cleaned)) {
    return cleaned;
  }

  const channels = await guild.channels.fetch();
  const matched = channels.find(
    (c) => c && c.type === ChannelType.GuildCategory && c.name.toLowerCase() === cleaned.toLowerCase()
  );

  return matched ? String(matched.id) : cleaned;
}

export async function resolveChannelId(guild, channelIdentifier) {
  if (!channelIdentifier) return null;
  const cleaned = String(channelIdentifier).trim();

  const mentionMatch = cleaned.match(/^<#(\d{17,20})>$/);
  if (mentionMatch) {
    return mentionMatch[1];
  }

  if (/^\d{17,20}$/.test(cleaned)) {
    return cleaned;
  }

  const channels = await guild.channels.fetch();
  const normalized = cleaned.replace(/^#/, '').toLowerCase();
  const matched = channels.find((c) => c && c.name.toLowerCase() === normalized);

  return matched ? String(matched.id) : cleaned;
}

export async function resolveMember(guild, memberIdentifier) {
  if (!memberIdentifier) return null;
  const cleaned = String(memberIdentifier).trim();

  const mentionMatch = cleaned.match(/^<@!?(\d{17,20})>$/);
  const targetId = mentionMatch ? mentionMatch[1] : cleaned;

  if (/^\d{17,20}$/.test(targetId)) {
    const member = await guild.members.fetch(targetId).catch(() => null);
    if (member) return member;
  }

  const members = await guild.members.fetch({ limit: 100 }).catch(() => guild.members.cache);
  const matched = members.find((m) =>
    m.user.username.toLowerCase() === cleaned.toLowerCase() ||
    m.user.tag.toLowerCase() === cleaned.toLowerCase() ||
    (m.nickname && m.nickname.toLowerCase() === cleaned.toLowerCase())
  );

  return matched || null;
}
