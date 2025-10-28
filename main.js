import fs from 'fs/promises';
import path from 'path';
import pipeline from './pipeline.js';
import enrich from './enrich.js';
import chalk from 'chalk';
import { convertToCsv, getStep, setStep } from './utils.js';
import { loadCompaniesFromCsv } from './csv-loader.js';

/**
 * Fonction principale qui orchestre l'ensemble du pipeline de scraping.
 */
async function main() {
    // 1. Récupérer les arguments de la ligne de commande
    // On ignore le premier argument si c'est '--' (ajouté par npm)
    let args = process.argv.slice(2);
    if (args[0] === '--') args = args.slice(1);

    // Détecter le mode d'enrichissement CSV
    const enrichCsvFlagIndex = args.findIndex(arg => arg === '--enrich-csv');
    const isEnrichCsvMode = enrichCsvFlagIndex !== -1;

    // Le premier argument est le nom de la source, ou le nom du fichier CSV.
    const sourceName = isEnrichCsvMode ? (args[enrichCsvFlagIndex + 1] ? path.basename(args[enrichCsvFlagIndex + 1], '.csv') : undefined) : args[0];
    // Le deuxième argument (optionnel) est le mode ('test').
    const isTestMode = args[1] === 'test';

    if (isTestMode) {
        console.log("🧪 Mode test activé.");
        console.log("-> Nettoyage des anciens fichiers de test et logs...");
        const testDir = path.join(process.cwd(), 'data', 'test');
        try {
            // Tente de lire le contenu du dossier. S'il n'existe pas, l'erreur est capturée.
            const files = await fs.readdir(testDir);
            const unlinkPromises = [];
            for (const file of files) {
                // Supprime les fichiers de données et de log de test
                if ((file.startsWith(`${sourceName}-`) && file.endsWith('.test.json')) || file === `errors-${sourceName}.log`) {
                    unlinkPromises.push(fs.unlink(path.join(testDir, file)));
                }
            }
            if (unlinkPromises.length > 0) {
                await Promise.all(unlinkPromises);
            }
            console.log("-> Nettoyage terminé.");
        } catch (err) {
            // Si le dossier n'existe pas (ENOENT), on ignore l'erreur. Sinon, on l'affiche.
            if (err.code !== 'ENOENT') {
                console.error("❌ Erreur lors du nettoyage des fichiers de test:", err);
            }
        }
    }

    // 2. Vérifier si un nom de source a été fourni
    if (!sourceName) {
        console.error("❌ Erreur : Vous devez spécifier un nom de source.");
        console.log("Exemple : node main.js frenchFab");
        process.exit(1); // Arrête le script avec un code d'erreur
    }

    console.log(chalk.bgBlueBright.black(`\n\n--- 🚀 DÉMARRAGE DU PIPELINE COMPLET POUR LA SOURCE : ${sourceName} ---\n`));

    // Si on est en mode enrichissement CSV, on exécute un pipeline dédié.
    if (isEnrichCsvMode) {
        const csvFilePath = args[enrichCsvFlagIndex + 1];
        if (!csvFilePath) {
            console.error("❌ Erreur : Vous devez spécifier le chemin du fichier CSV après --enrich-csv.");
            process.exit(1);
        }
        console.log(chalk.yellow(`Mode d'enrichissement CSV activé pour le fichier : ${csvFilePath}`));

        try {
            // 1. Charger les données depuis le CSV
            const companiesFromCsv = loadCompaniesFromCsv(csvFilePath); // La fonction est synchrone
            console.log(`-> ${companiesFromCsv.length} entreprises chargées depuis le CSV.`);

            // 2. Sauvegarder ces données comme si elles venaient de l'étape "details"
            await setStep(sourceName, 'details', companiesFromCsv, isTestMode);

            // 3. Lancer les étapes d'enrichissement et de conversion
            await runEnrichmentPipeline(sourceName, isTestMode);
            return; // Termine l'exécution ici.
        } catch (error) {
            handleCriticalError(error);
        }
    }

    try {
        // 3. Importer dynamiquement le module scraper correspondant
        const scraperPath = `./scrapers/${sourceName}.js`;
        const scraperModule = await import(scraperPath);
        const scraper = scraperModule.default; // On récupère l'objet exporté par "export default"

        // 4. Lancer le pipeline
        if (scraper.directDetails) {
            console.log(chalk.yellow('Scraper avec détails directs détecté. Étapes 1 & 2 fusionnées.'));
            const stepName = 'details';
            const existingDetails = await getStep(sourceName, stepName, isTestMode);
            if (existingDetails.length > 0) {
                console.log(`✅ Étapes 1 & 2 déjà complétées. ${existingDetails.length} entreprises trouvées.`);
            } else {
                console.log(`-> Lancement de la collecte des détails pour ${sourceName}...`);
                const detailsList = await scraper.getList(isTestMode);
                await setStep(sourceName, stepName, detailsList, isTestMode);
                console.log(`✅ Étapes 1 & 2 terminées. ${detailsList.length} détails sauvegardés.`);
            }
        } else {
            // Étape 1 : Récupère la liste des URLs
            await pipeline.runGetListStep(sourceName, scraper, isTestMode);

            // Étape 2 : Scrape les détails de chaque page
            await pipeline.runGetDetailsStep(sourceName, scraper, isTestMode);
        }

        // Lancer les étapes d'enrichissement
        await runEnrichmentPipeline(sourceName, isTestMode);
    } catch (error) {
        handleCriticalError(error, sourceName);
    }
}
async function runEnrichmentPipeline(sourceName, isTestMode) {
    // Étape 3a : Enrichit avec l'API SIRENE
    await enrich.enrichWithSirene(sourceName, isTestMode);

    // Étape 3b : Enrichit avec les URLs LinkedIn
    await enrich.enrichWithLinkedIn(sourceName, isTestMode);

    // Étape 4 : Convertit les données finales en fichiers CSV
    await convertToCsv(sourceName, isTestMode);

    console.log(chalk.bgBlueBright.black(`\n\n--- ✅ PIPELINE TERMINÉ AVEC SUCCÈS POUR LA SOURCE : ${sourceName} ---\n`));
}

function handleCriticalError(error, sourceName = '') {
    if (error.code === 'ERR_MODULE_NOT_FOUND') {
        console.error(chalk.red.bold(`\n\n--- ❌ ERREUR CRITIQUE ---`));
        console.error(`Le scraper pour la source "${sourceName}" n'a pas été trouvé.`);
        console.error(`Veuillez vérifier qu'un fichier nommé "${sourceName}.js" existe bien dans le dossier "/scrapers".`);
    } else {
        console.error(chalk.red.bold("\n\n--- ❌ UNE ERREUR CRITIQUE A ARRÊTÉ LE PIPELINE ---"));
        console.error(error);
    }
    process.exit(1);
}

main();