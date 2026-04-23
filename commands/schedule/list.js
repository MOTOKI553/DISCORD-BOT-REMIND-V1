const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { db } = require('./remind.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remind-list')
        .setDescription('登録されている予定を表示します')
        .setContexts([0, 1, 2]),

    async execute(interaction) {
        const reminders = await db.find({ eventDate: { $gt: Date.now() } }).sort({ eventDate: 1 });

        if (reminders.length === 0) {
            return await interaction.reply({ content: '現在登録されている予定はありません。', ephemeral: true });
        }

        const embed = new EmbedBuilder()
            .setTitle('📅 現在の予定一覧')
            .setColor(0x00FF00);

        reminders.forEach((r, index) => {
            embed.addFields({
                name: `${index + 1}. ${r.title} (${r.priority})`,
                value: `日時: ${r.dateStr}\n繰り返し: ${r.repeat}\nID: \`${r._id}\``
            });
        });

        await interaction.reply({ embeds: [embed], ephemeral: true });
    },
};