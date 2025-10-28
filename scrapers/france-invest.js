import fetch from 'node-fetch';
import * as cheerio from 'cheerio';
import chalk from 'chalk';
import cliProgress from 'cli-progress';

/**
 * Récupère la liste de base avec tous les détails directement depuis l'annuaire.
 * Cette source ne nécessite pas d'étape getDetails séparée.
 * @param {boolean} [isTestMode=false] - Si true, retourne un jeu de données limité.
 * @returns {Promise<Array<object>>}
 */
async function getList(isTestMode = false) {
    console.log("-> Lancement de la collecte pour France Invest...");
    const results = [];
    const maxPages = isTestMode ? 1 : 44;
    const URL = "https://www.franceinvest.eu/annuaire-des-membres/page/";

    const progressBar = new cliProgress.SingleBar({
        format: `   -> Page {value}/{total} | ${chalk.blue('{bar}')} | {percentage}% | {payload}`
    }, cliProgress.Presets.shades_classic);
    progressBar.start(maxPages, 0, { payload: 'Initialisation...' });

    for (let i = 1; i <= maxPages; i++) {
        progressBar.update(i, { payload: `${results.length} entreprises trouvées` });
        const response = await fetch(URL + i);
        const html = await response.text();
        const $ = cheerio.load(html);

        $('article.card div.card-body').each((idx, el) => {
            const card = $(el);
            const nom = card.find('h1.card-title').text().trim();
            
            let website = '';
            let email = '';
            let telephone = '';
            let fullAddress = '';

            card.find('dl dt').each((j, dt) => {
                const dtElement = $(dt);
                const ddElement = dtElement.next('dd');
                const iconAlt = dtElement.find('svg').attr('alt');

                switch (iconAlt) {
                    case 'marker':
                        fullAddress = ddElement.text().trim();
                        break;
                    case 'gsm':
                        telephone = ddElement.text().trim();
                        break;
                    case 'email':
                        email = ddElement.find('a').attr('href')?.replace('mailto:', '');
                        break;
                    case 'web':
                        website = ddElement.find('a').attr('href');
                        break;
                }
            });

            let adresse = '';
            let codePostal = '';
            let ville = '';
            const addressMatch = fullAddress.match(/(\d{5})\s(.+)/);
            if (addressMatch) {
                codePostal = addressMatch[1];
                ville = addressMatch[2].trim();
                const addressEndIndex = fullAddress.indexOf(codePostal);
                adresse = fullAddress.substring(0, addressEndIndex).trim();
            } else {
                adresse = fullAddress;
            }

            results.push({ nom, website, email, telephone, adresse, codePostal, ville, lien: website });
        });
    }

    progressBar.stop();
    console.log(`\n-> getList a terminé. ${results.length} entreprises trouvées.`);
    return results;
}

export default { getList, directDetails: true };