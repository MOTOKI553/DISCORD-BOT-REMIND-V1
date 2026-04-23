const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Partials } = require('discord.js');
const { Hono } = require('hono');
const { serve } = require('@hono/node-server');

const app = new Hono();
app.get("/", (c) => c.json({ status: "ok", message: "Bot is active!" }));

const token = process.env.DISCORD_TOKEN;
const port = process.env.PORT || 10000;

const client = new Client({ 
    intents: [
        GatewayIntentBits.Guilds,               
        GatewayIntentBits.DirectMessages,      
        GatewayIntentBits.GuildMessages,       
        GatewayIntentBits.MessageContent       
    ],
    partials: [Partials.Channel, Partials.Message, Partials.User]
});

// コマンド読み込み
client.commands = new Collection();
const foldersPath = path.join(__dirname, 'commands');
if (fs.existsSync(foldersPath)) {
    const commandFolders = fs.readdirSync(foldersPath);
    for (const folder of commandFolders) {
        const commandsPath = path.join(foldersPath, folder);
        const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));
        for (const file of commandFiles) {
            const filePath = path.join(commandsPath, file);
            const command = require(filePath);
            if ('data' in command && 'execute' in command) client.commands.set(command.data.name, command);
        }
    }
}

// ログインに成功した時の処理
client.once('ready', async () => {
    console.log(`【成功】${client.user.tag} でログインしました。`);
    
    // ログイン成功後にWebサーバーを起動する
    serve({ fetch: app.fetch, port: port }, (info) => {
        console.log(`Webサーバー起動完了。Port: ${info.port}`);
    });

    try {
        const remindFile = client.commands.get('remind');
        if (remindFile && remindFile.db) {
            const reminders = await remindFile.db.find({ eventDate: { $gt: Date.now() } });
            reminders.forEach(r => remindFile.setReminder(client, r));
            console.log(`[Database] ${reminders.length} 件の予定を復元しました。`);
        }
    } catch (error) {
        console.error('復元エラー:', error);
    }
});

// インタラクション処理はそのまま（省略せず記述してください）
client.on('interactionCreate', async interaction => {
    if (interaction.isAutocomplete()) {
        const command = client.commands.get(interaction.commandName);
        if (command) await command.autocomplete(interaction);
        return;
    }
    if (!interaction.isChatInputCommand()) return;
    const command = client.commands.get(interaction.commandName);
    if (!command) return;
    try {
        await command.execute(interaction);
    } catch (error) {
        console.error(error);
        if (interaction.replied || interaction.deferred) {
            await interaction.followUp({ content: 'エラーが発生しました。', ephemeral: true });
        } else {
            await interaction.reply({ content: 'エラーが発生しました。', ephemeral: true });
        }
    }
});

// ログイン実行
console.log("Discordへのログインを開始...");
client.login(token).catch(err => {
    console.error("ログイン失敗:", err.message);
    // ログイン失敗してもWebサーバーだけは立てておく（Renderのエラー回避）
    serve({ fetch: app.fetch, port: port });
});