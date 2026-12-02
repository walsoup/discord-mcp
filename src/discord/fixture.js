import { Collection, ChannelType, PermissionsBitField, PermissionFlagsBits } from 'discord.js';

const GUILD_ID = '910000000000000001';
const messagesByChannel = new Map();
let seq = 1000;

function nextId() {
  seq += 1;
  return `91000000000000${seq}`;
}

function collectionOf(items) {
  const col = new Collection();
  for (const item of items) col.set(item.id, item);
  return col;
}

function makeMessage(channel, content, author) {
  return {
    id: nextId(),
    content,
    author,
    embeds: [],
    pinned: false,
    reactions: { cache: new Collection() },
    attachments: [],
    createdAt: new Date()
  };
}

const botAuthor = {
  id: '910000000000000099',
  username: 'mcp-fixture',
  tag: 'mcp-fixture#0000',
  bot: true
};

function makeChannel({ id, name, type, position, parentId = null, topic = null }) {
  const text = type === ChannelType.GuildText || type === ChannelType.GuildAnnouncement;
  const channel = {
    id,
    name,
    type,
    parentId,
    position,
    topic,
    nsfw: false,
    rateLimitPerUser: 0,
    permissionOverwrites: { cache: new Collection() },
    isTextBased() {
      return text;
    },
    messages: {
      fetch: async ({ limit = 25 } = {}) => {
        const all = messagesByChannel.get(id) || [];
        const slice = all.slice(-limit).reverse();
        return collectionOf(slice);
      }
    },
    async send(payload) {
      const msg = makeMessage(channel, payload.content || '', botAuthor);
      const list = messagesByChannel.get(id) || [];
      list.push(msg);
      messagesByChannel.set(id, list);
      return msg;
    }
  };
  return channel;
}

const channels = [
  makeChannel({ id: '910000000000000101', name: 'general', type: ChannelType.GuildText, position: 0, topic: 'fixture text channel' }),
  makeChannel({ id: '910000000000000102', name: 'rules', type: ChannelType.GuildText, position: 1 }),
  makeChannel({ id: '910000000000000103', name: 'lounge', type: ChannelType.GuildVoice, position: 2 })
];

messagesByChannel.set(channels[0].id, [
  makeMessage(channels[0], 'fixture: welcome to #general', {
    id: '910000000000000201',
    username: 'ada',
    tag: 'ada#1001',
    bot: false
  })
]);

function makeRole(id, name, position, flags, color) {
  return {
    id,
    name,
    position,
    hexColor: color,
    hoist: position > 0,
    mentionable: false,
    managed: false,
    members: { size: position === 0 ? 4 : 1 },
    permissions: new PermissionsBitField(flags)
  };
}

const roles = [
  makeRole(GUILD_ID, '@everyone', 0, [PermissionFlagsBits.ViewChannel], '#000000'),
  makeRole('910000000000000011', 'Member', 1, [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages], '#99aab5'),
  makeRole('910000000000000012', 'Moderator', 2, [PermissionFlagsBits.ManageMessages, PermissionFlagsBits.KickMembers], '#e67e22')
];

const guild = {
  id: GUILD_ID,
  name: 'Fixture Guild',
  channels: {
    fetch: async (id) => {
      if (!id) return collectionOf(channels);
      return channels.find((c) => c.id === id) || null;
    }
  },
  roles: {
    fetch: async (id) => {
      if (!id) return collectionOf(roles);
      return roles.find((r) => r.id === id) || null;
    }
  }
};

export function isFixtureMode() {
  return process.env.DISCORD_MCP_FIXTURE === '1';
}

export function getFixtureGuild() {
  return guild;
}

export function getFixtureClient() {
  return {
    user: { id: botAuthor.id, username: botAuthor.username, tag: botAuthor.tag },
    isReady: () => true,
    guilds: {
      fetch: async () => collectionOf([guild])
    }
  };
}
