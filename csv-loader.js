import fs from 'fs'; // On utilise la version synchrone de fs
import { parse } from 'csv-parse/sync';

/**
 * Charge les données d'un fichier CSV et les transforme pour le pipeline d'enrichissement.
 * @param {string} filePath - Le chemin vers le fichier CSV.
 * @returns {Array<object>} - Un tableau d'objets entreprise.
 */
export function loadCompaniesFromCsv(filePath) {
    try {
        const fileContent = fs.readFileSync(filePath, 'utf-8');

        // Utilise csv-parse/sync pour lire le fichier de manière synchrone.
        // `delimiter` indique que les colonnes sont séparées par des points-virgules.
        // `columns: true` utilise la première ligne comme en-tête.
        // `skip_empty_lines: true` ignore les lignes vides.
        const records = parse(fileContent, {
            delimiter: ';',
            columns: true,
            skip_empty_lines: true,
            trim: true
        });

        // Transforme les données du CSV au format attendu par l'étape "details".
        const companies = records.map(record => {
            // On normalise les clés (ex: "Nom" -> "nom") et on s'assure que les champs essentiels existent.
            return {
                nom: record['Nom'] || '',
                website: record['Site'] || '',
                codePostal: record['Code Postal'] || '', // Important pour l'enrichissement SIRENE
                // On garde les autres champs pour ne perdre aucune donnée.
                ...record
            };
        });

        return companies;

    } catch (error) {
        console.error(`❌ Erreur lors de la lecture ou du traitement du fichier CSV : ${filePath}`);
        throw error; // Propage l'erreur pour arrêter le script.
    }
}