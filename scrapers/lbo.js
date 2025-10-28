import fetch from 'node-fetch';
import * as cheerio from 'cheerio';
import chalk from 'chalk';

/**
 * Récupère la liste de base.
 * @param {boolean} [isTestMode=false] - Si true, retourne un jeu de données limité.
 * @returns {Promise<Array<{nom: string, lien: string}>>}
 */
async function getList(isTestMode = false) {
    console.log("-> Lancement de getList pour la nouvelle source...");
    // ... Logique pour scraper la liste des URLs.
    const URL = "https://annuairecorporatefinance.fr/secteurs/fonds-et-societes-de-capital-investissement/page/";
    const results = [];
    const maxPages = isTestMode ? 1 : 22;
    for (let i = 1; i <= maxPages; i++) {
        const response = await fetch(URL + i); // C'est la bonne requête ! A NE PAS MODIFIER
        const html = await response.text();
        const $ = cheerio.load(html);
        $('article.card.companies--item div.companies--infos').each((i, el) => {
            results.push({
                nom: $(el).find('div.companies--title h2').text().trim(),
                lien: $(el).find('a').eq(0).attr('href'),
            })
        })
        const status = `   -> Page ${chalk.blue(i)}/${maxPages} traitée | ${chalk.green(results.length)} entreprises trouvées`;
        process.stdout.write(status + '\r');
    }
    process.stdout.write('\n'); // On fait un saut de ligne final
    console.log(`\n-> getList a terminé. ${results.length} entreprises trouvées.`);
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
        codePostal: '',
        website: '',
        contacts: [] // Initialisation pour les contacts de l'équipe
    };

    // --- Informations générales ---
    details.type = $('section.section--company-title ul.types--listing li').map((i, el) => $(el).text().trim()).get().join(', ');
    details.description = $('section#identite div.company--introduction').text().trim();

    // --- Itération sur les informations de contact ---
    $('div.company--infos ul li').each((i, el) => {
        const labelElement = $(el).find('span.infos--label');
        if (!labelElement.length) return;

        // On clone le span, on retire l'icône <i>, puis on récupère le texte.
        const labelText = labelElement.clone().find('i').remove().end().text().trim();
        if (!labelText) return;

        // Normalisation du label (ex: "Site web" => "site_web")
        const label = labelText.toLowerCase().replace(/\s+/g, '_').replace(':', '');

        // Extraction de la valeur en clonant le <li> et en retirant le label
        const valueElement = $(el).clone();
        valueElement.find('span.infos--label').remove();
        const valueText = valueElement.text().trim();

        switch (label) {
            case 'adresse':
                details.adresse = valueText;
                const codePostalMatch = valueText.match(/\d{5}/);
                if (codePostalMatch) {
                    details.codePostal = codePostalMatch[0];
                }
                break;
            case 'site_web':
                // On prend le href de la balise <a>
                details.website = valueElement.find('a').attr('href');
                break;
            case 'téléphone':
                details.telephone = valueText;
                break;
            case 'email':
                details.email = valueText;
                break;
            case 'expertises':
                // On récupère le texte de chaque lien d'expertise
                details.expertises = valueElement.find('a').map((i, a) => $(a).text().trim()).get().join(', ');
                break;
            default:
                // Pour les autres cas comme "fondée_en"
                details[label] = valueText;
                break;
        }
    });

    // --- Itération sur les membres de l'équipe ---
    $('ul.team--listing li.team--item').each((i, el) => {
        const fullName = $(el).find('h3.h4').text().trim();
        const fonction = $(el).find('p').text().trim();

        if (fullName && fonction) {
            // Sépare le nom complet en prénom(s) et nom de famille
            const nameParts = fullName.split(' ').filter(p => p); // Filtre les espaces vides
            const nom = nameParts.pop() || ''; // Le dernier élément est le nom
            const prenom = nameParts.join(' '); // Le reste est le prénom

            details.contacts.push({
                prenom,
                nom,
                fonction
            });
        }
    });
    return details;
}

export default { getList, getDetails };