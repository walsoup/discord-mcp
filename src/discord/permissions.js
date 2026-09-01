import { PermissionsBitField, PermissionFlagsBits } from 'discord.js';

export const PERMISSION_FLAGS = [
  'CreateInstantInvite',
  'KickMembers',
  'BanMembers',
  'Administrator',
  'ManageChannels',
  'ManageGuild',
  'AddReactions',
  'ViewAuditLog',
  'PrioritySpeaker',
  'Stream',
  'ViewChannel',
  'SendMessages',
  'SendTTSMessages',
  'ManageMessages',
  'EmbedLinks',
  'AttachFiles',
  'ReadMessageHistory',
  'MentionEveryone',
  'UseExternalEmojis',
  'ViewGuildInsights',
  'Connect',
  'Speak',
  'MuteMembers',
  'DeafenMembers',
  'MoveMembers',
  'UseVAD',
  'ChangeNickname',
  'ManageNicknames',
  'ManageRoles',
  'ManageWebhooks',
  'ManageGuildExpressions',
  'ManageEmojisAndStickers',
  'UseApplicationCommands',
  'RequestToSpeak',
  'ManageEvents',
  'ManageThreads',
  'CreatePublicThreads',
  'CreatePrivateThreads',
  'UseExternalStickers',
  'SendMessagesInThreads',
  'UseEmbeddedActivities',
  'ModerateMembers',
  'ViewCreatorMonetizationAnalytics',
  'UseSoundboard',
  'UseExternalSounds',
  'SendVoiceMessages',
  'SendPolls',
  'UseExternalApps'
];

export function validatePermissions(permNames = []) {
  const valid = [];
  const invalid = [];

  for (const name of permNames) {
    const matched = PERMISSION_FLAGS.find(
      (flag) => flag.toLowerCase() === String(name).toLowerCase()
    );
    if (matched) {
      valid.push(matched);
    } else {
      invalid.push(name);
    }
  }

  return { valid, invalid, isValid: invalid.length === 0 };
}

export function namesToBitfield(permNames = []) {
  const { valid, invalid } = validatePermissions(permNames);
  if (invalid.length > 0) {
    console.warn(`[Discord MCP] Unknown permission names ignored: ${invalid.join(', ')}`);
  }

  let bitfield = 0n;
  for (const perm of valid) {
    if (PermissionFlagsBits[perm]) {
      bitfield |= PermissionFlagsBits[perm];
    }
  }
  return bitfield;
}

export function bitfieldToNames(bitfield) {
  if (bitfield === undefined || bitfield === null) return [];
  const bf = new PermissionsBitField(BigInt(bitfield));
  const names = [];

  for (const flag of PERMISSION_FLAGS) {
    if (PermissionFlagsBits[flag] && bf.has(PermissionFlagsBits[flag])) {
      names.push(flag);
    }
  }

  return names;
}
