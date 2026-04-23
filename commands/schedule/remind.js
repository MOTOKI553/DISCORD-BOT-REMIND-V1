const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const schedule = require('node-schedule');
const Datastore = require('nedb-promises');
const path = require('path');

const db = Datastore.create({ filename: path.join(__dirname, '../../reminders.db'), autoload: true });

module.exports = {
    db,
    data: new SlashCommandBuilder()
        .setName('remind')
        .setDescription('リマインダーを設定します')
        .setContexts([0, 1, 2])
        .addStringOption(option => option.setName('title').setDescription('タイトル').setRequired(true))
        .addStringOption(option => option.setName('description').setDescription('内容').setRequired(true))
        .addStringOption(option => option.setName('date').setDescription('日付 (0520, 明日, 今日)').setRequired(true))
        .addStringOption(option => option.setName('time').setDescription('時刻 (1500, 15:00)').setRequired(true))
        .addStringOption(option =>
            option.setName('priority').setDescription('優先度').setRequired(true)
                .addChoices(
                    { name: '🔴 高', value: 'High' },
                    { name: '🟡 中', value: 'Medium' },
                    { name: '🔵 低', value: 'Low' }
                ))
        .addStringOption(option =>
            option.setName('repeat').setDescription('繰り返し').setRequired(true)
                .addChoices(
                    { name: 'なし', value: 'none' },
                    { name: '毎日', value: 'daily' },
                    { name: '毎週', value: 'weekly' }
                ))
        .addStringOption(option =>
            option.setName('target').setDescription('通知方法').setRequired(true)
                .addChoices({ name: 'この場所(DM/Channel)', value: 'channel' }, { name: 'DM', value: 'dm' }))
        .addStringOption(option =>
            option.setName('who').setDescription('通知対象').setRequired(true)
                .addChoices({ name: '自分のみ', value: 'me' }, { name: '全員', value: 'all' })),

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });

        const title = interaction.options.getString('title');
        const priority = interaction.options.getString('priority');
        const repeat = interaction.options.getString('repeat');
        
        const now = new Date();
        let targetYear = now.getFullYear();
        let targetMonth, targetDay;
        const dateInput = interaction.options.getString('date');

        if (dateInput === '今日') { targetMonth = now.getMonth(); targetDay = now.getDate(); }
        else if (dateInput === '明日') { const d = new Date(); d.setDate(now.getDate() + 1); targetMonth = d.getMonth(); targetDay = d.getDate(); }
        else {
            const dMatch = dateInput.replace(/\//g, '').match(/(\d{1,2})(\d{2})/);
            if (!dMatch) return await interaction.editReply('日付形式エラー (例: 0520)');
            targetMonth = parseInt(dMatch[1]) - 1; targetDay = parseInt(dMatch[2]);
        }
        const tInput = interaction.options.getString('time').replace(/:/g, '');
        const tMatch = tInput.match(/(\d{1,2})(\d{2})/);
        if (!tMatch) return await interaction.editReply('時刻形式エラー (例: 1500)');
        
        const eventDate = new Date(targetYear, targetMonth, targetDay, parseInt(tMatch[1]), parseInt(tMatch[2]));
        if (eventDate < now && !['今日','明日'].includes(dateInput)) eventDate.setFullYear(targetYear + 1);

        const isDM = !interaction.guildId;

        const reminderData = {
            title, description: interaction.options.getString('description'),
            dateStr: `${eventDate.toLocaleString('ja-JP')}`,
            eventDate: eventDate.getTime(),
            priority, repeat,
            userId: interaction.user.id,
            target: interaction.options.getString('target'),
            who: interaction.options.getString('who'),
            channelId: isDM ? interaction.user.id : interaction.channelId,
            isDM: isDM
        };

        const newDoc = await db.insert(reminderData);
        await interaction.editReply(`✅ 登録完了！${isDM ? ' (DMに通知します)' : ''}`);
        this.setReminder(interaction.client, newDoc);
    },

    setReminder(client, data) {
        let rule;
        if (data.repeat === 'daily') rule = { hour: new Date(data.eventDate).getHours(), minute: new Date(data.eventDate).getMinutes() };
        else if (data.repeat === 'weekly') rule = { dayOfWeek: new Date(data.eventDate).getDay(), hour: new Date(data.eventDate).getHours(), minute: new Date(data.eventDate).getMinutes() };
        else rule = new Date(data.eventDate);

        const colorMap = { High: 0xFF0000, Medium: 0xFFFF00, Low: 0x0000FF };

        schedule.scheduleJob(rule, async () => {
            const exists = await db.findOne({ _id: data._id });
            if (!exists) return;

            const embed = new EmbedBuilder()
                .setTitle(`⏰ ${data.priority === 'High' ? '【重要】' : ''}${data.title}`)
                .setDescription(data.description)
                .setColor(colorMap[data.priority] || 0x00AE86)
                .setTimestamp();

            try {
                if (data.isDM || data.target === 'dm') {
                    const user = await client.users.fetch(data.userId);
                    await user.send({ embeds: [embed] });
                } else {
                    const channel = await client.channels.fetch(data.channelId);
                    await channel.send({ content: data.who === 'all' ? '@everyone' : `<@${data.userId}>`, embeds: [embed] });
                }
            } catch (e) { console.error(e); }
            
            if (data.repeat === 'none') await db.remove({ _id: data._id });
        });
    }
};