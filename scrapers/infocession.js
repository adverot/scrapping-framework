//content-advisors-card-container
import fetch from 'node-fetch';
import * as cheerio from 'cheerio';

const URL = "https://www.infocession.fr/investisseurs";

/**
 * Récupère la liste de base.
 * @param {boolean} [isTestMode=false] - Si true, retourne un jeu de données limité.
 * @returns {Promise<Array<{nom: string, lien: string}>>}
 */
async function getList(isTestMode = false) {
    console.log("-> Lancement de getList pour la nouvelle source...");
    const results = [
        // { nom: "...", lien: "..." }
    ];
    const response = await fetch(URL);
    const html = await response.text();
    const $ = cheerio.load(html);
    $('div.content-advisors-card-container').each((i, el) => {
        results.push({
            nom: $(el).find('div.title').text().trim(),
            lien: $(el).find('a.advisor').attr('href')
        })
    });
    console.log(`-> getList a trouvé ${results.length} éléments.`);
    return results;
}

/**
 * Scrape les détails d'une seule page.
 * @param {string} lien - L'URL de la page à scraper.
 * @returns {Promise<object>}
 */
async function getDetails(lien) {
    const response = await fetch(lien);
    const html = await response.text();
    const $ = cheerio.load(html);
    const link = $('div.links-xs a').attr('href');
    const mentionsLegales = await fetch((link + '/mentions-legales').replace('//','/'));
    if (!mentionsLegales.ok) {
        
    }
    const details = {
        description: $('div.description p').text().trim(),
        website: link,
    };
    return details;
}

export default { getList, getDetails };