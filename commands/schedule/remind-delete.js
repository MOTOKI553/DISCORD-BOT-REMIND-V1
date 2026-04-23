const { SlashCommandBuilder } = require('discord.js');
const { db } = require('./remind.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remind-delete')
        .setDescription('予定を選択して削除します')
        .setContexts([0, 1, 2])
        .addStringOption(option => 
            option.setName('target')
                .setDescription('削除する予定を選択')
                .setRequired(true)
                .setAutocomplete(true)),

    async autocomplete(interaction) {
        const focusedValue = interaction.options.getFocused();
        const reminders = await db.find({ eventDate: { $gt: Date.now() } }).sort({ eventDate: 1 });
        const filtered = reminders.filter(r => r.title.includes(focusedValue));
        await interaction.respond(
            filtered.map(r => ({ name: `${r.title} (${r.dateStr})`, value: r._id })).slice(0, 25)
        );
    },

    async execute(interaction) {
        const id = interaction.options.getString('target');
        const numRemoved = await db.remove({ _id: id });

        if (numRemoved > 0) {
            await interaction.reply({ content: `🗑️ 予定を削除しました。`, ephemeral: true });
        } else {
            await interaction.reply({ content: '❌ 予定が見つかりませんでした。', ephemeral: true });
        }
    },
};