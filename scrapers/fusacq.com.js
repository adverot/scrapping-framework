import fetch from 'node-fetch';
import * as cheerio from 'cheerio';
import chalk from 'chalk';
import cliProgress from 'cli-progress';

const URL = "https://www.fusacq.com/annuaire-fonds-investissement_fr_?page=";

/**
 * Récupère la liste de base.
 * @param {boolean} [isTestMode=false] - Si true, retourne un jeu de données limité.
 * @returns {Promise<Array<{nom: string, lien: string}>>}
 */
async function getList(isTestMode = false) {
    console.log("-> Lancement de getList pour la source fusacq.com...");
    const maxPages = isTestMode ? 1 : 17;
    const results = [];

    const progressBar = new cliProgress.SingleBar({
        format: `   -> Page {value}/{total} | ${chalk.blue('{bar}')} | {percentage}% | {payload}`
    }, cliProgress.Presets.shades_classic);
    progressBar.start(maxPages, 0, { payload: 'Initialisation...' });

    for (let i = 1; i <= maxPages; i++) {
        progressBar.update(i, { payload: `${results.length} entreprises trouvées` });
        const response = await fetch(URL + i);
        const html = await response.text();
        const $ = cheerio.load(html);
        $('div.card-body').each((idx, el) => {
            const card = $(el);
            const linkElement = card.find('h5.titre_annonce_orange a');
            const nom = linkElement.text().trim();
            const lien = 'https://www.fusacq.com' + linkElement.attr('href');
            
            if (nom && lien) {
                results.push({ nom, lien });
            }
        });
    }
    progressBar.stop();
    console.log(`\n-> getList a terminé. ${results.length} éléments trouvés.`);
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

    const details = {
        description: '',
        adresse: '',
        codePostal: '',
        ville: '',
        telephone: '',
        website: '',
        contact: '',
    };

    const container = $('ul.cat_regions');
    if (!container.length) {
        return details;
    }

    const getInfoByIcon = (iconClass) => {
        const parentLi = container.find(`i.${iconClass}`).parent();
        if (!parentLi.length) return '';
        return parentLi.clone().find('i').remove().end().text().trim();
    };

    // Address, Postal Code, City
    const addressLi1 = container.find('i.fa-map-marker-alt').parent();
    if (addressLi1.length) {
        details.adresse = addressLi1.clone().find('i').remove().end().text().trim();
        const cityLineLi = addressLi1.next('li');
        if (cityLineLi.length && cityLineLi.find('i').length === 0) {
            const cityLine = cityLineLi.text().trim();
            const match = cityLine.match(/^(\d{5})\s+(.*)/);
            if (match) {
                details.codePostal = match[1];
                details.ville = match[2].replace(/france/i, '').trim();
            }
        }
    }

    details.telephone = getInfoByIcon('fa-phone');
    details.contact = getInfoByIcon('fa-user');

    details.description = $('div.card-body div.ml-sm-5').text().trim();
    
    const websiteLink = container.find('i.fa-globe-americas').parent().find('a');
    if (websiteLink.length) {
        details.website = websiteLink.attr('href');
    }

    return details;
}

export default { getList, getDetails };