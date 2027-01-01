import type { PortId } from './ports.ts';
import type { Water } from './waters.ts';

/** Every claim here was read in its source, listed in docs, history. Do not add one from memory. */
export interface Note {
  readonly text: string;
  readonly source: string;
  readonly url: string;
}

const wiki = (text: string, title: string, page = title): Note => ({
  text,
  source: `Wikipedia: ${title}`,
  url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.replaceAll(' ', '_'))}`,
});

const liberated = (text: string): Note => ({
  text,
  source: 'Domingues da Silva and others, Journal of African History, 2014',
  url: 'https://doi.org/10.1017/S0021853714000371',
});
const crowther = (text: string): Note => ({
  text,
  source: 'Samuel Crowther, letter of 1837',
  url: 'https://archive.org/details/journalsofrevjam00scho',
});
const amirell = (text: string): Note => ({
  text,
  source: 'Stefan Eklöf Amirell, Pirates of Empire, chapter 3',
  url: 'https://doi.org/10.1017/9781108594516.004',
});
const buckley = (text: string): Note => ({
  text,
  source: 'C. B. Buckley, An Anecdotal History of Old Times in Singapore',
  url: 'https://archive.org/details/ananecdotalhist00buckgoog',
});

export const NOTES: Readonly<Record<PortId, readonly Note[]>> = {
  portsmouth: [
    {
      text: "The East India Company's ships used to call at Spithead, the anchorage off Portsmouth, and then leave past the Needles.",
      source: 'E. Keble Chatterton, The Old East Indiamen',
      url: 'https://www.gutenberg.org/ebooks/54561',
    },
    wiki(
      'Parliament banned British people from the Atlantic slave trade in 1807. The next year the Royal Navy formed a squadron, based at Portsmouth, to stop slave ships off West Africa.',
      'West Africa Squadron',
    ),
  ],
  funchal: [
    wiki(
      'Ships bound for the East Indies had long called at Madeira and taken on its wine. Heat and movement on the voyage improved the taste. That was found out when some came back unsold.',
      'Madeira wine',
    ),
  ],
  praia: [
    wiki(
      'Some of the Cape Verde islands made huge amounts of salt, and sold it to cod fishermen. A slave trader, Manuel António Martins, helped to run the islands until 1823.',
      'History of Cape Verde',
    ),
    {
      text: 'Charles Darwin landed here in 1832. From the sea he thought the place looked desolate: it had not rained for a year, and there was hardly a green leaf.',
      source: 'Charles Darwin, The Voyage of the Beagle',
      url: 'https://www.gutenberg.org/ebooks/944',
    },
  ],
  freetown: [
    wiki(
      'Freetown was founded in 1792 by 1,196 African Americans, many of whom had escaped from slavery.',
      'Freetown',
    ),
    liberated(
      'More than half of all the people freed from slave ships were landed here: 99,466 of them. Freedom had limits. Before 1816 more than a quarter were put into the army, with no choice. Later most were sent to villages nearby, and many walked home.',
    ),
    crowther(
      'Samuel Crowther, taken off a slave ship as a boy, was landed here in June 1822. Six months later he could read. He became a teacher, and wrote down what had happened to him.',
    ),
  ],
  'cape-town': [
    wiki(
      'Table Bay is a poor harbour. Winter storms from the north-west drove many sailing ships ashore.',
      'Table Bay',
    ),
    wiki(
      'Britain charged a much lower duty on Cape wine than on Portuguese wine, so the wine made here went to Britain, not east.',
      'History of South African wine',
    ),
    wiki(
      'Many people here were enslaved, brought from other parts of Africa and from Asia. The end of slavery was proclaimed in 1834.',
      'History of the Cape Colony from 1806 to 1870',
    ),
  ],
  'port-louis': [
    wiki(
      'In 1825 Britain began to tax sugar from Mauritius no more than sugar from the West Indies. It grew fast to supply Britain, not the east. Enslaved people did the work, and slavery lasted until 1835.',
      'British Mauritius',
    ),
  ],
  galle: [
    wiki(
      'Galle was the most important harbour in Ceylon until one was built at Colombo in 1873.',
      'Galle Harbour',
    ),
    wiki(
      'Ceylon was one of the very few places in the world where cinnamon grew, and Britain took over the plantations from the Dutch.',
      'British Ceylon',
    ),
  ],
  penang: [
    wiki(
      'The East India Company took Penang from the Sultan of Kedah in 1786. Pepper was planted soon after, and it became a busy free port.',
      'History of Penang',
    ),
  ],
  singapore: [
    wiki(
      'Singapore charged no customs duty, so Bugis, Chinese and Arab traders flocked here to avoid Dutch rules. By 1825 it traded more than twice as much as Penang.',
      'Founding years of modern Singapore',
    ),
    {
      text: 'Bugis traders brought pepper, rattan and gold dust, and left with British cloth, iron and salt. Opium and guns were traded here too.',
      source: 'Library of Congress country study: Singapore',
      url: 'https://countrystudies.us/singapore/5.htm',
    },
    buckley(
      'In the 1820s a voyage from England took four or five months. In 1822 not one ship came straight here from England: European goods arrived by roundabout routes.',
    ),
  ],
};

/** What there is to know about a stretch of sea. */
export const SEA_NOTES: Readonly<Record<Water, { readonly title: string; readonly notes: readonly Note[] }>> =
  {
    'north-atlantic': {
      title: 'Why your chart looks odd',
      notes: [
        wiki(
          'This chart uses Mercator’s projection, the standard one for navigation since the 18th century. A steady compass course is a straight line on it. The price is that land far from the equator looks too big: Greenland seems as large as Africa, which is really 14 times its size.',
          'Mercator projection',
        ),
      ],
    },
    'west-africa': {
      title: 'The slave ships',
      notes: [
        liberated(
          'Slave ships crossed here for decades after Britain banned the trade. They landed 2.8 million enslaved Africans. Patrols by several navies freed 181,000 people: only about 6 in every 100.',
        ),
        crowther(
          'Samuel Crowther was one of 187 people on a slave ship that the Navy caught in 1822. Before it sailed, men and boys had been chained together by the neck and locked in a room, “almost suffocated, or bruised to death”. He was so used to being captured that he took the sailors for “new conquerors”.',
        ),
      ],
    },
    'southern-ocean': {
      title: 'Why go so far south?',
      notes: [
        wiki(
          'Strong west winds blow round the world in the far south. From 1611 Dutch ships used them to cross to Java, which halved the voyage. The danger was turning north too late, because nobody could measure well how far east they had come. Many were wrecked on Australia.',
          'Brouwer Route',
        ),
      ],
    },
    malacca: {
      title: 'Who were the pirates?',
      notes: [
        amirell(
          'Raiders came here from all around: Malays from Johor, Riau and Brunei, Bugis, Dayaks, Acehnese, and Iranun from the Philippines. Some were small bands. Others were backed in secret by local rulers, and raided coasts mainly to capture people as slaves. Most of their victims were local traders in small boats.',
        ),
        amirell(
          'Why? Raffles blamed the Dutch, whose trading rules had ruined local trade and local rulers. Others said that Malays were pirates by nature. In 1832 the British admiral here refused to treat people as pirates without proof. British ports made things worse themselves, by selling weapons.',
        ),
      ],
    },
  };
