import type { PortId } from './ports.ts';

/** Every claim here was read in its source on 2026-12-30. Do not add one from memory. */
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
    wiki(
      'The Royal Navy brought captured slave ships to courts here. Its squadron freed about 150,000 people, but caught only about 6 in every 100 of the ships that carried people across the Atlantic.',
      'West Africa Squadron',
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
  ],
};
