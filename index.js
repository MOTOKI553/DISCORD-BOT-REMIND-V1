const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Partials } = require('discord.js');
const { Hono } = require('hono');
const { serve } = require('@hono/node-server');

// --- 1. Honoの設定（Renderのスリープ防止用） ---
const app = new Hono();

// アクセスしたときに「動いてるよ」と返事をする
app.get("/", (c) => {
    return c.json({
        status: "ok",
        message: "Discord Bot is running and awake!",
        timestamp: new Date().toISOString(),
    });
});

// Renderが指定するポート、またはデフォルトで10000番を使用する設定
const port = process.env.PORT || 10000;

serve({
    fetch: app.fetch,
    port: port
}, (info) => {
    console.log(`Webサーバーが起動しました。Port: ${info.port}`);
});


// --- 2. Discord Botの設定 ---
const token = process.env.DISCORD_TOKEN;

const client = new Client({ 
    intents: [
        GatewayIntentBits.Guilds,               
        GatewayIntentBits.DirectMessages,      
        GatewayIntentBits.GuildMessages,       
        GatewayIntentBits.MessageContent       
    ],
    partials: [
        Partials.Channel, 
        Partials.Message, 
        Partials.User     
    ]
});

client.commands = new Collection();
const foldersPath = path.join(__dirname, 'commands');

// commandsフォルダが存在するか確認してから読み込む
if (fs.existsSync(foldersPath)) {
    const commandFolders = fs.readdirSync(foldersPath);
    for (const folder of commandFolders) {
        const commandsPath = path.join(foldersPath, folder);
        const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));
        for (const file of commandFiles) {
            const filePath = path.join(commandsPath, file);
            const command = require(filePath);
            if ('data' in command && 'execute' in command) {
                client.commands.set(command.data.name, command);
            }
        }
    }
}

client.once('ready', async () => {
    console.log(`${client.user.tag} でログインしました。`);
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

// Botを起動
client.login(token);