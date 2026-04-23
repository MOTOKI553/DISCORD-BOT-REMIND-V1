const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('timer')
        .setDescription('指定した分後に通知します')
        .setContexts([0, 1, 2])
        .addIntegerOption(option => option.setName('minutes').setDescription('何分後？').setRequired(true))
        .addStringOption(option => option.setName('title').setDescription('内容').setRequired(true)),

    async execute(interaction) {
        const mins = interaction.options.getInteger('minutes');
        const title = interaction.options.getString('title');

        await interaction.reply({ content: `⏱️ ${mins}分後に通知します。`, ephemeral: true });

        setTimeout(async () => {
            const embed = new EmbedBuilder()
                .setTitle(`🔔 タイマー: ${title}`)
                .setDescription(`${mins}分経過しました。`)
                .setColor(0xFFA500)
                .setTimestamp();

            await interaction.followUp({ content: `<@${interaction.user.id}>`, embeds: [embed] });
        }, mins * 60 * 1000);
    },
};