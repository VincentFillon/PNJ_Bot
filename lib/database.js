import 'dotenv/config.js';
import { google } from 'googleapis';
import { Character } from './character.js';
import { Player } from './player.js';

const auth = new google.auth.GoogleAuth({
  keyFile: 'credentials.json',
  // Les "scopes" définissent ce que le bot a le droit de faire
  scopes: [
    'https://www.googleapis.com/auth/spreadsheets', // Editeur
  ],
});

const sheets = google.sheets({ version: 'v4', auth });

/**
 * Charge les personnages depuis la Google Sheet et retourne un objet
 * contenant des instances de la classe Character.
 * @return {Promise<Object>} Un objet où les clés sont les noms des personnages et les valeurs sont des instances de Character.
 */
export const loadCharacters = async () => {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.SPREADSHEET_ID,
      range: `${process.env.CHARACTERS_SHEET_NAME}!A:N`,
    });

    const rows = response.data.values;
    if (!rows || rows.length < 2) {
      // On vérifie qu'il y a au moins un en-tête et une ligne de données
      console.log('Aucune donnée de personnage trouvée dans la Google Sheet.');
      return {};
    }

    const headers = rows[0];
    // On trouve l'index de chaque colonne pour rendre le code plus robuste
    const nameIndex = headers.indexOf('name');
    const descriptionIndex = headers.indexOf('description');
    const personalityIndex = headers.indexOf('personality');
    const mainRoleIndex = headers.indexOf('mainRole');
    const knowledgeIndex = headers.indexOf('knowledge');
    const goalsIndex = headers.indexOf('goals');
    const avatarIndex = headers.indexOf('avatar');
    const locationIndex = headers.indexOf('location');
    const alignmentIndex = headers.indexOf('alignment');
    const factionIndex = headers.indexOf('faction');
    const raceIndex = headers.indexOf('race');
    const level_CR_Index = headers.indexOf('level_CR');
    const statusIndex = headers.indexOf('status');
    const notesIndex = headers.indexOf('notes');

    const charactersData = rows.slice(1).map(
      row =>
        // Directement créer une nouvelle instance de Character
        new Character(
          row[nameIndex],
          row[descriptionIndex],
          row[personalityIndex],
          row[mainRoleIndex],
          row[knowledgeIndex],
          row[goalsIndex],
          row[avatarIndex],
          row[locationIndex],
          row[alignmentIndex],
          row[factionIndex],
          row[raceIndex],
          row[level_CR_Index],
          row[statusIndex],
          row[notesIndex]
        )
    );

    // Transforme le tableau d'instances en un objet où la clé est le nom du personnage
    const charactersObject = {};
    for (const char of charactersData) {
      if (char.name) {
        charactersObject[char.name] = char;
      }
    }

    console.log('Instances de personnages créées avec succès depuis Google Sheets !');
    return charactersObject;
  } catch (error) {
    console.error('Erreur lors de la création des instances de personnages:', error);
    return {};
  }
};

/**
 * Sauvegarde (ajoute ou met à jour) un personnage dans la Google Sheet.
 * @param {Character} character L'instance du personnage à sauvegarder.
 * @returns {Promise<boolean>} true si la sauvegarde a réussi, false sinon.
 */
export const saveCharacter = async character => {
  try {
    // --- Étape 1 : Vérifier si le personnage existe déjà ---
    const range = `${process.env.CHARACTERS_SHEET_NAME}!A:A`; // On lit la colonne des noms
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.SPREADSHEET_ID,
      range,
    });

    const rows = response.data.values || [];
    // On cherche l'index de la ligne (1-based pour l'API Sheets)
    const rowIndex = rows.findIndex((row, i) => i > 0 && row[0] === character.name);

    // Les données du personnage dans le bon ordre (selon les en-têtes)
    const characterData = [
      character.name,
      character.description,
      character.personality,
      character.mainRole,
      character.knowledge,
      character.goals,
      character.avatar,
      character.location,
      character.alignment,
      character.faction,
      character.race,
      character.level_CR,
      character.status,
      character.notes,
    ];

    if (rowIndex !== -1) {
      // --- Cas 2 : Le personnage existe -> MISE À JOUR ---
      console.log(`Le personnage "${character.name}" existe à la ligne ${rowIndex + 1}. Mise à jour...`);
      const updateRange = `${process.env.CHARACTERS_SHEET_NAME}!A${rowIndex + 1}:N${rowIndex + 1}`;
      await sheets.spreadsheets.values.update({
        spreadsheetId: process.env.SPREADSHEET_ID,
        range: updateRange,
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [characterData],
        },
      });
      console.log('Mise à jour réussie.');
    } else {
      // --- Cas 3 : Le personnage n'existe pas -> AJOUT ---
      console.log(`Le personnage "${character.name}" n'existe pas. Ajout...`);
      await sheets.spreadsheets.values.append({
        spreadsheetId: process.env.SPREADSHEET_ID,
        range: `${process.env.CHARACTERS_SHEET_NAME}!A:N`,
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [characterData],
        },
      });
      console.log('Ajout réussi.');
    }
    return true;
  } catch (error) {
    console.error(`Erreur lors de la sauvegarde du personnage "${character.name}":`, error);
    return false;
  }
};

/**
 * Supprime un personnage de la Google Sheet en fonction de son nom.
 * @param {string} characterName Le nom du personnage à supprimer.
 * @returns {Promise<boolean>} true si la suppression a réussi, false sinon.
 */
export const deleteCharacter = async characterName => {
  try {
    // --- Étape 1 : Trouver le numéro de la ligne du personnage ---
    console.log(`Recherche de la ligne pour le personnage "${characterName}"...`);
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.SPREADSHEET_ID,
      range: `${process.env.CHARACTERS_SHEET_NAME}!A:A`, // On ne lit que la colonne des noms pour être efficace
    });

    const rows = response.data.values;
    if (!rows) {
      console.log('Aucun personnage trouvé dans la feuille.');
      return false;
    }

    // On cherche l'index de la ligne qui correspond au nom (l'API est 0-indexed)
    // On ignore l'en-tête (i > 0)
    const rowIndex = rows.findIndex((row, i) => i > 0 && row[0] === characterName);

    if (rowIndex === -1) {
      console.log(`Personnage "${characterName}" non trouvé.`);
      return false;
    }

    // --- Étape 2 : Préparer et envoyer la requête de suppression ---
    console.log(`Personnage trouvé à la ligne ${rowIndex + 1}. Préparation de la suppression...`);

    // Pour supprimer une ligne, nous avons besoin de l'ID numérique de la feuille (onglet), pas seulement son nom.
    const sheetMetadata = await sheets.spreadsheets.get({ spreadsheetId: process.env.SPREADSHEET_ID });
    const sheet = sheetMetadata.data.sheets.find(s => s.properties.title === process.env.CHARACTERS_SHEET_NAME);
    const sheetId = sheet.properties.sheetId;

    const request = {
      deleteDimension: {
        range: {
          sheetId: sheetId,
          dimension: 'ROWS',
          startIndex: rowIndex, // L'index de la ligne à supprimer
          endIndex: rowIndex + 1, // On ne supprime qu'une seule ligne
        },
      },
    };

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: process.env.SPREADSHEET_ID,
      resource: {
        requests: [request],
      },
    });

    console.log(`Personnage "${characterName}" supprimé avec succès.`);
    return true;
  } catch (error) {
    console.error(`Erreur lors de la suppression du personnage "${characterName}":`, error);
    return false;
  }
};

/**
 * Charge les joueurs depuis la Google Sheet et retourne un objet
 * contenant des instances de la classe Player.
 * @return {Promise<Object>} Un objet où les clés sont les noms des joueurs et les valeurs sont des instances de Player.
 */
export const loadPlayers = async () => {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.SPREADSHEET_ID,
      range: `${process.env.PLAYERS_SHEET_NAME}!A:I`,
    });

    const rows = response.data.values;
    if (!rows || rows.length < 2) {
      // On vérifie qu'il y a au moins un en-tête et une ligne de données
      console.log('Aucune donnée de joueur trouvée dans la Google Sheet.');
      return {};
    }

    const headers = rows[0];
    // On trouve l'index de chaque colonne pour rendre le code plus robuste
    const nameIndex = headers.indexOf('name');
    const raceIndex = headers.indexOf('race');
    const sexIndex = headers.indexOf('sex');
    const classeIndex = headers.indexOf('classe');
    const ageIndex = headers.indexOf('age');
    const appearanceIndex = headers.indexOf('appearance');
    const demeanorIndex = headers.indexOf('demeanor');
    const reputationIndex = headers.indexOf('reputation');
    const notable_itemsIndex = headers.indexOf('notable_items');

    const playersData = rows.slice(1).map(
      row =>
        // Directement créer une nouvelle instance de Player
        new Player(
          row[nameIndex],
          row[raceIndex],
          row[sexIndex],
          row[classeIndex],
          row[ageIndex],
          row[appearanceIndex],
          row[demeanorIndex],
          row[reputationIndex],
          row[notable_itemsIndex]
        )
    );

    // Transforme le tableau d'instances en un objet où la clé est le nom du joueur
    const playersObject = {};
    for (const player of playersData) {
      if (player.name) {
        playersObject[player.name] = player;
      }
    }

    console.log('Instances de joueurs créées avec succès depuis Google Sheets !');
    return playersObject;
  } catch (error) {
    console.error('Erreur lors de la création des instances de joueurs:', error);
    return {};
  }
};

/**
 * Sauvegarde (ajoute ou met à jour) un joueur dans la Google Sheet.
 * @param {Player} player L'instance du joueur à sauvegarder.
 * @returns {Promise<boolean>} true si la sauvegarde a réussi, false sinon.
 */
export const savePlayer = async player => {
  try {
    // --- Étape 1 : Vérifier si le joueur existe déjà ---
    const range = `${process.env.PLAYERS_SHEET_NAME}!A:A`; // On lit la colonne des noms
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.SPREADSHEET_ID,
      range,
    });

    const rows = response.data.values || [];
    // On cherche l'index de la ligne (1-based pour l'API Sheets)
    const rowIndex = rows.findIndex((row, i) => i > 0 && row[0] === player.name);

    // Les données du joueur dans le bon ordre (selon les en-têtes)
    const playerData = [
      player.name,
      player.race,
      player.sex,
      player.classe,
      player.age,
      player.appearance,
      player.demeanor,
      player.reputation,
      player.notable_items,
    ];

    if (rowIndex !== -1) {
      // --- Cas 2 : Le joueur existe -> MISE À JOUR ---
      console.log(`Le joueur "${player.name}" existe à la ligne ${rowIndex + 1}. Mise à jour...`);
      const updateRange = `${process.env.PLAYERS_SHEET_NAME}!A${rowIndex + 1}:G${rowIndex + 1}`;
      await sheets.spreadsheets.values.update({
        spreadsheetId: process.env.SPREADSHEET_ID,
        range: updateRange,
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [playerData],
        },
      });
      console.log('Mise à jour réussie.');
    } else {
      // --- Cas 3 : Le joueur n'existe pas -> AJOUT ---
      console.log(`Le joueur "${player.name}" n'existe pas. Ajout...`);
      await sheets.spreadsheets.values.append({
        spreadsheetId: process.env.SPREADSHEET_ID,
        range: `${process.env.PLAYERS_SHEET_NAME}!A:G`,
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [playerData],
        },
      });
      console.log('Ajout réussi.');
    }
    return true;
  } catch (error) {
    console.error(`Erreur lors de la sauvegarde du joueur "${player.name}":`, error);
    return false;
  }
};

/**
 * Supprime un joueur de la Google Sheet en fonction de son nom.
 * @param {string} playerName Le nom du joueur à supprimer.
 * @returns {Promise<boolean>} true si la suppression a réussi, false sinon.
 */
export const deletePlayer = async playerName => {
  try {
    // --- Étape 1 : Trouver le numéro de la ligne du joueur ---
    console.log(`Recherche de la ligne pour le joueur "${playerName}"...`);
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.SPREADSHEET_ID,
      range: `${process.env.PLAYERS_SHEET_NAME}!A:A`, // On ne lit que la colonne des noms pour être efficace
    });

    const rows = response.data.values;
    if (!rows) {
      console.log('Aucun joueur trouvé dans la feuille.');
      return false;
    }

    // On cherche l'index de la ligne qui correspond au nom (l'API est 0-indexed)
    // On ignore l'en-tête (i > 0)
    const rowIndex = rows.findIndex((row, i) => i > 0 && row[0] === characterName);

    if (rowIndex === -1) {
      console.log(`Personnage "${characterName}" non trouvé.`);
      return false;
    }

    // --- Étape 2 : Préparer et envoyer la requête de suppression ---
    console.log(`Joueur trouvé à la ligne ${rowIndex + 1}. Préparation de la suppression...`);

    // Pour supprimer une ligne, nous avons besoin de l'ID numérique de la feuille (onglet), pas seulement son nom.
    const sheetMetadata = await sheets.spreadsheets.get({ spreadsheetId: process.env.SPREADSHEET_ID });
    const sheet = sheetMetadata.data.sheets.find(s => s.properties.title === process.env.PLAYERS_SHEET_NAME);
    const sheetId = sheet.properties.sheetId;

    const request = {
      deleteDimension: {
        range: {
          sheetId: sheetId,
          dimension: 'ROWS',
          startIndex: rowIndex, // L'index de la ligne à supprimer
          endIndex: rowIndex + 1, // On ne supprime qu'une seule ligne
        },
      },
    };

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: process.env.SPREADSHEET_ID,
      resource: {
        requests: [request],
      },
    });

    console.log(`Joueur "${playerName}" supprimé avec succès.`);
    return true;
  } catch (error) {
    console.error(`Erreur lors de la suppression du joueur "${playerName}":`, error);
    return false;
  }
};

const DB = {
  loadCharacters,
  saveCharacter,
  deleteCharacter,
  loadPlayers,
  savePlayer,
  deletePlayer,
};

export default DB;
