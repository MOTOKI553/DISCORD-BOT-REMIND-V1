const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Partials } = require('discord.js');
const { Hono } = require('hono');
const { serve } = require('@hono/node-server');

// --- 1. Honoの設定（Renderのスリープ防止用） ---
const app = new Hono();

app.get("/", (c) => {
    return c.json({
        status: "ok",
        message: "Discord Bot is running and awake!",
        timestamp: new Date().toISOString(),
    });
});

const port = process.env.PORT || 10000;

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

// コマンドの読み込み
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
            if ('data' in command && 'execute' in command) {
                client.commands.set(command.data.name, command);
            }
        }
    }
}

// ログイン成功時の処理
client.once('ready', async () => {
    console.log(`【成功】${client.user.tag} でログインしました。`);
    
    // ログインに成功してからWebサーバーを起動
    serve({
        fetch: app.fetch,
        port: port
    }, (info) => {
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

// インタラクション（スラッシュコマンド）の処理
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

// --- 3. ログイン実行と診断ログ ---
console.log("--- ログイン診断開始 ---");

if (!token || token.trim() === "") {
    console.error("【致命的】DISCORD_TOKEN が空っぽです。Environmentの設定を確認してください。");
} else {
    const tokenRegex = /^[A-Za-z0-9\._\-]+$/;
    console.log(`トークンの長さ: ${token.length} 文字`);
    console.log(`トークンの形式（不正な記号がないか）: ${tokenRegex.test(token) ? "正常" : "異常（余計な文字が含まれています）"}`);
    console.log(`トークンの先頭4文字: ${token.substring(0, 4)}`);
}

console.log("Discordへのログインを試行中...");

client.login(token)
    .then(() => {
        console.log("client.login プロミスが解決されました。");
    })
    .catch(err => {
        console.error("【ログイン失敗ログ】:", err.message);
        // 失敗してもRenderを無理やりLiveにするためにサーバーを立てる
        serve({ fetch: app.fetch, port: port });
    });

// 万が一ログインが「保留（止まった状態）」になった時の保険
setTimeout(() => {
    if (!client.isReady()) {
        console.log("--- 警告: 30秒経過してもログインが完了しません ---");
        // 強制的にサーバーを立ててRenderのタイムアウトを防ぐ
        serve({ fetch: app.fetch, port: port }, (info) => {
            console.log(`(緊急起動) Webサーバーを起動しました。Port: ${info.port}`);
        });
    }
}, 30000);