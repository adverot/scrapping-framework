import fs from 'fs/promises';
import path from 'path';
import fetch from 'node-fetch';
import * as cheerio from 'cheerio';

/**
 * Récupère la liste de base depuis le fichier JSON local.
 * Cette fonction lit les données brutes et les prépare pour le pipeline.
 * @returns {Promise<Array<{nom: string, lien: string}>>}
 */
async function getList() {
    console.log("-> Lancement de getList pour la source crack-it...");
    const filePath = path.join(process.cwd(), 'data', 'crack-it', 'crack-it.json');
    try {
        const fileContent = await fs.readFile(filePath, 'utf-8');
        const companies = JSON.parse(fileContent);
        
        // On mappe les données au format attendu par le pipeline {nom, lien}
        const results = companies
            .map(c => ({
                nom: c.nom,
                lien: c.website // Le "lien" pour cette source est directement le site web
            }))
            .filter(c => c.lien && c.lien.startsWith('http'));

        console.log(`-> getList a trouvé ${results.length} entreprises à traiter depuis le fichier JSON.`);
        return results;
    } catch (error) {
        console.error(`❌ Erreur lors de la lecture du fichier ${filePath}:`, error);
        return [];
    }
}

/**
 * Tente de trouver un code postal en scrappant la page d'accueil du site de l'entreprise.
 * Cette information est cruciale pour l'enrichissement SIRENE.
 * @param {string} lien - L'URL du site web de l'entreprise.
 * @returns {Promise<object>}
 */
async function getDetails(lien) {
    const details = {
        codePostal: '',
        website: lien // On conserve le site web pour les étapes suivantes
    };

    const postalCodeRegex = /\b\d{5}\b/g;
    const allPostalCodes = new Set(); // Utilise un Set pour éviter les doublons

    // Fonction utilitaire pour scraper une URL et ajouter les codes postaux trouvés au Set
    const scrapePageForPostalCodes = async (url) => {
        try {
            const response = await fetch(url, { timeout: 8000 });
            if (response.ok) {
                const html = await response.text();
                const $ = cheerio.load(html);
                const bodyText = $('body').text();
                const matches = bodyText.match(postalCodeRegex);
                if (matches) {
                    matches.forEach(code => allPostalCodes.add(code));
                }
            }
        } catch (error) {
            // On ignore les erreurs (ex: 404, timeout), on n'aura juste pas de codes de cette page.
        }
    };

    // 1. Scraper la page d'accueil
    await scrapePageForPostalCodes(lien);

    // 2. Tenter de scraper la page des mentions légales
    try {
        const legalPageUrl = new URL('/mentions-legales', lien).href;
        await scrapePageForPostalCodes(legalPageUrl);
    } catch (e) {
        // L'URL de base n'était peut-être pas valide, on ignore.
    }

    // 3. Choisir le meilleur code postal parmi ceux trouvés
    if (allPostalCodes.size > 0) {
        const codes = Array.from(allPostalCodes);
        // Priorité 1: Paris (75)
        let bestCode = codes.find(code => code.startsWith('75'));
        // Priorité 2: Petite couronne (92, 93, 94)
        if (!bestCode) {
            bestCode = codes.find(code => ['92', '93', '94'].includes(code.substring(0, 2)));
        }
        // Priorité 3: Le premier trouvé, quel qu'il soit
        if (!bestCode) {
            bestCode = codes[0];
        }
        details.codePostal = bestCode;
    }

    return details;
}

export default { getList, getDetails };