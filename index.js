import 'dotenv/config.js';
import { Client, GatewayIntentBits } from 'discord.js';
import OpenAI from 'openai';
import DB from './lib/database.js';
import { generateGroupDescription } from './lib/utils.js'
import { Character } from './lib/character.js'

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildWebhooks],
});

const openai = new OpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENAI_API_KEY,
});

let characters = [];
let players = [];
let groupDescription = '';



async function loadCharacters() {
  console.log('Mise à jour des personnages depuis Google Sheets...');
  const charactersData = await DB.loadCharacters();

  if (Object.keys(charactersData).length > 0) {
    characters = Object.values(charactersData);
    console.log(`${characters.length} personnages ont été mis à jour avec succès !`);
  } else {
    console.error("Aucun personnage n'a pu être chargé lors de la mise à jour.");
  }
}

async function loadPlayers() {
  console.log('Mise à jour des joueurs depuis Google Sheets...');
  const playersData = await DB.loadPlayers();

  if (Object.keys(playersData).length > 0) {
    players = Object.values(playersData);
    groupDescription = generateGroupDescription(players);
    console.log(`${players.length} joueurs ont été mis à jour avec succès !`);
  } else {
    console.error("Aucun joueur n'a pu être chargé lors de la mise à jour.");
  }
}

async function loadAll() {
  await loadCharacters();
  await loadPlayers();
}

async function startBot() {
  await loadAll();

  if (characters.length === 0) {
    console.error("Démarrage impossible: aucun personnage n'a été chargé initialement.");
    return;
  }

  setInterval(loadAll, 3000000); // Toutes les 5 minutes

  client.on('ready', () => {
    console.log(`Connecté en tant que ${client.user.tag}`);
  });

  client.on('messageCreate', async message => {
    if (message.author.bot) return;

    // Commandes admin
    if (message.author.id !== process.env.ADMIN_ID) {
      await message.reply('Seul l\'admin peut utiliser cette commande');
      return;
    }

    if (message.content === `${process.env.COMMAND_PREFIX}reload`) {
      await message.reply('Rechargement manuel de la liste des personnages et des joueurs en cours...');
      await loadAll();
      await message.channel.send(`Mise à jour terminée. ${characters.length} personnages et ${players.length} joueurs sont maintenant disponibles.`);
      return;
    }

    // Créer un personnage
    if (message.content.startsWith(`${process.env.COMMAND_PREFIX}createcharacter `)) {
      const args = message.content.slice(`${process.env.COMMAND_PREFIX}createcharacter `.length).split('|');
      if (args.length < 13) {
        await message.reply('Usage: !createcharacter nom|description|personnalité|rôle|connaissances|objectifs|avatar|lieu|alignement|faction|race|niveau|statut|notes');
        return;
      }

      const newChar = new Character(...args);
      await DB.saveCharacter(newChar);
      await loadCharacters();
      await message.reply(`Personnage ${newChar.name} créé avec succès !`);
      return;
    }

    // Modifier un personnage
    if (message.content.startsWith(`${process.env.COMMAND_PREFIX}editcharacter `)) {
      const [name, field, ...valueParts] = message.content.slice(`${process.env.COMMAND_PREFIX}editcharacter `.length).split(' ');
      const value = valueParts.join(' ');

      const char = characters.find(c => c.name.toLowerCase() === name.toLowerCase());
      if (!char) {
        await message.reply(`Personnage ${name} introuvable`);
        return;
      }

      if (!char[field]) {
        await message.reply(`Champ ${field} invalide`);
        return;
      }

      char[field] = value;
      await DB.saveCharacter(char);
      await loadCharacters();
      await message.reply(`Personnage ${name} mis à jour (${field} = ${value})`);
      return;
    }

    // Supprimer un personnage
    if (message.content.startsWith(`${process.env.COMMAND_PREFIX}deletecharacter `)) {
      const name = message.content.slice(`${process.env.COMMAND_PREFIX}deletecharacter `.length);
      await DB.deleteCharacter(name);
      await loadCharacters();
      await message.reply(`Personnage ${name} supprimé`);
      return;
    }

    // Créer un joueur
    if (message.content.startsWith(`${process.env.COMMAND_PREFIX}createplayer `)) {
      const args = message.content.slice(`${process.env.COMMAND_PREFIX}createplayer `.length).split('|');
      if (args.length < 5) {
        await message.reply('Usage: !createplayer nom|race|sexe|classe|age|apparance|comportement|réputation|objet(s) notable(s)');
        return;
      }

      const newPlayer = new Player(...args);
      await DB.savePlayer(newPlayer);
      await loadPlayers();
      await message.reply(`Joueur ${newPlayer.name} créé avec succès !`);
      return;
    }

    // Modifier un joueur
    if (message.content.startsWith(`${process.env.COMMAND_PREFIX}editplayer `)) {
      const [name, field, ...valueParts] = message.content.slice(`${process.env.COMMAND_PREFIX}editplayer `.length).split(' ');
      const value = valueParts.join(' ');

      const player = players.find(p => p.name.toLowerCase() === name.toLowerCase());
      if (!player) {
        await message.reply(`Joueur ${name} introuvable`);
        return;
      }

      if (!player[field]) {
        await message.reply(`Champ ${field} invalide`);
        return;
      }

      player[field] = value;
      await DB.savePlayer(player);
      await loadPlayers();
      await message.reply(`Joueur ${name} mis à jour (${field} = ${value})`);
      return;
    }

    // Supprimer un joueur
    if (message.content.startsWith(`${process.env.COMMAND_PREFIX}deleteplayer `)) {
      const name = message.content.slice(`${process.env.COMMAND_PREFIX}deleteplayer `.length);
      await DB.deletePlayer(name);
      await loadPlayers();
      await message.reply(`Joueur ${name} supprimé`);
      return;
    }

    const player = players.find(p => message.author.displayName.toLowerCase() === p.name.toLowerCase());
    const character = characters.find(c => message.content.startsWith(`${process.env.COMMAND_PREFIX}${c.name} `));

    if (character) {
      try {
        const prompt = message.content.slice(`${process.env.COMMAND_PREFIX}${character.name} `.length);

        // --- Début de la gestion améliorée du contexte ---

        const CONTEXT_TURN_LIMIT = 10; // On cherche les 10 derniers tours (1 tour = 1 user + 1 assistant)
        const MESSAGE_SCAN_LIMIT = 200; // On ne scanne pas plus de 200 messages au total

        const history = [];
        let messagesScanned = 0;
        let lastMessageId = message.id;

        while (history.length < CONTEXT_TURN_LIMIT * 2 && messagesScanned < MESSAGE_SCAN_LIMIT) {
          const messagesToFetch = Math.min(100, MESSAGE_SCAN_LIMIT - messagesScanned);
          const fetchedMessages = await message.channel.messages.fetch({
            limit: messagesToFetch,
            before: lastMessageId,
          });

          if (fetchedMessages.size === 0) {
            break; // Plus de messages à récupérer
          }

          for (const msg of fetchedMessages.values()) {
            // Message d'un joueur au PNJ
            if (msg.content.startsWith(`${process.env.COMMAND_PREFIX}${character.name} `)) {
              const msgPlayer = players.find(p => msg.author.displayName.toLowerCase() === p.name.toLowerCase());
              const authorName = msgPlayer ? msgPlayer.name : msg.author.displayName;
              history.push({
                role: 'user',
                content: `${authorName}: ${msg.content.slice(`${process.env.COMMAND_PREFIX}${character.name} `.length)}`,
              });
            }
            // Réponse du PNJ (via son webhook)
            if (msg.author.username === character.name && msg.webhookId) {
              history.push({ role: 'assistant', content: msg.content });
            }
          }

          messagesScanned += fetchedMessages.size;
          lastMessageId = fetchedMessages.last().id;
        }

        // L'historique est récupéré à l'envers, on le remet dans l'ordre chronologique
        history.reverse();

        // --- Fin de la gestion du contexte ---

        const response = await openai.chat.completions.create({
          model: process.env.OPENAI_MODEL,
          messages: [
            {
              role: 'system',
              content: character.getSystemInstructions(groupDescription),
            },
            ...history,
            {
              role: 'user',
              content: `${player.name}: ${prompt}`,
            },
          ],
        });

        if (response.choices.length > 0) {
          await character.speak(message.channel, response.choices[0].message.content);
        }
      } catch (error) {
        console.error("Une erreur est survenue lors de l'interaction avec le PNJ :", error);
        await message.reply('Désolé, je rencontre une petite difficulté. Réessayez dans un instant.');
      }
    }
  });

  client.login(process.env.DISCORD_BOT_TOKEN);
}

startBot();
