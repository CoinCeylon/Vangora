import heroArenaImg from '@/src/assets/images/hero_arena_stage_1795454905491.jpg';
import colomboMusicImg from '@/src/assets/images/event_colombo_music_1795454906667.jpg';
import kandyCricketImg from '@/src/assets/images/event_kandy_cricket_1795454905428.jpg';
import galleElectronicImg from '@/src/assets/images/event_galle_electronic_1795454905329.jpg';
import type { StaticImageData } from 'next/image';
import plutusBlueprint from '@/contracts/cardano/plutus.json';

const BUNDLED_MARKET_CBOR =
  plutusBlueprint.validators.find((v) => v.title === 'ticket_market.ticket_market.spend')
    ?.compiledCode || '';
const BUNDLED_POLICY_CBOR =
  plutusBlueprint.validators.find((v) => v.title === 'ticket_policy.ticket_policy.mint')
    ?.compiledCode || '';

export const NOCTIS_CONFIG = {
  network: (process.env.NEXT_PUBLIC_NETWORK || 'preprod') as 'preprod',
  koiosUrl: process.env.NEXT_PUBLIC_KOIOS_URL || 'https://preprod.koios.rest/api/v1',
  proofServerUrl: process.env.NEXT_PUBLIC_PROOF_SERVER_URL || 'http://localhost:6300',
  midnightIndexerUrl:
    process.env.NEXT_PUBLIC_MIDNIGHT_INDEXER_URL ||
    'https://indexer.preprod.midnight.network/api/v0',
  midnightIndexerWsUrl:
    process.env.NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL ||
    'wss://indexer.preprod.midnight.network/api/v0/ws',
  cardanoScriptAddress: process.env.NEXT_PUBLIC_CARDANO_SCRIPT_ADDRESS || '',
  cardanoPolicyId: process.env.NEXT_PUBLIC_CARDANO_POLICY_ID || '',
  cardanoMarketCbor: process.env.NEXT_PUBLIC_CARDANO_MARKET_CBOR || BUNDLED_MARKET_CBOR,
  cardanoPolicyCbor: process.env.NEXT_PUBLIC_CARDANO_POLICY_CBOR || BUNDLED_POLICY_CBOR,
  midnightContractAddress: process.env.NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS || '',
  organizerAddress: process.env.NEXT_PUBLIC_ORGANIZER_ADDRESS || '',
  cexplorerBaseUrl: 'https://preprod.cexplorer.io',
} as const;

export const HERO_BANNER_IMAGE = heroArenaImg;

export type TicketTierId = 'GENERAL' | 'VIP_18_PLUS' | 'STUDENT_ZK';

export interface EventTierConfig {
  id: TicketTierId;
  label: string;
  priceAda: number;
  discountNote: string;
  requireMinAge18: boolean;
  requireStudent: boolean;
}

export interface EventTemplate {
  eventId: string;
  title: string;
  category: 'Concert' | 'Cricket' | 'Festival';
  venue: string;
  city: string;
  dateDisplay: string;
  supply: number;
  basePriceAda: number;
  maxResaleMarkupPercent: number;
  royaltyPercent: number;
  image: StaticImageData;
  tiers: EventTierConfig[];
}

export const EVENT_TEMPLATES: EventTemplate[] = [
  {
    eventId: 'COLOMBO_SUNSET_2026',
    title: 'Colombo Sunset Live: Colombo Soundwaves',
    category: 'Concert',
    venue: 'Nelum Pokuna Open-Air Amphitheater',
    city: 'Colombo',
    dateDisplay: '14 Dec 2026 · 19:00 IST',
    supply: 2500,
    basePriceAda: 25,
    maxResaleMarkupPercent: 10,
    royaltyPercent: 5,
    image: colomboMusicImg,
    tiers: [
      {
        id: 'GENERAL',
        label: 'General Standing',
        priceAda: 25,
        discountNote: 'Standard CIP-68 Pass',
        requireMinAge18: false,
        requireStudent: false,
      },
      {
        id: 'VIP_18_PLUS',
        label: '18+ VIP Deck',
        priceAda: 45,
        discountNote: 'Midnight ZK Age Proof',
        requireMinAge18: true,
        requireStudent: false,
      },
      {
        id: 'STUDENT_ZK',
        label: 'University Student (-50%)',
        priceAda: 12.5,
        discountNote: 'ZK University Attestation',
        requireMinAge18: false,
        requireStudent: true,
      },
    ],
  },
  {
    eventId: 'KANDY_T20_CLASH_2026',
    title: 'Lanka T20 Night Clash: Colombo vs Kandy',
    category: 'Cricket',
    venue: 'Pallekele International Cricket Stadium',
    city: 'Kandy',
    dateDisplay: '22 Dec 2026 · 18:30 IST',
    supply: 18000,
    basePriceAda: 18,
    maxResaleMarkupPercent: 10,
    royaltyPercent: 5,
    image: kandyCricketImg,
    tiers: [
      {
        id: 'GENERAL',
        label: 'Grass Embankment',
        priceAda: 18,
        discountNote: 'Standard CIP-68 Pass',
        requireMinAge18: false,
        requireStudent: false,
      },
      {
        id: 'VIP_18_PLUS',
        label: '18+ Pavilion Hospitality',
        priceAda: 55,
        discountNote: 'Midnight ZK Age Proof',
        requireMinAge18: true,
        requireStudent: false,
      },
      {
        id: 'STUDENT_ZK',
        label: 'University Student (-50%)',
        priceAda: 9,
        discountNote: 'ZK University Attestation',
        requireMinAge18: false,
        requireStudent: true,
      },
    ],
  },
  {
    eventId: 'GALLE_FORT_NOCTURNE_2026',
    title: 'Galle Fort Nocturne Electronic Showcase',
    category: 'Festival',
    venue: 'Galle Fort Rampart Bastion',
    city: 'Galle',
    dateDisplay: '31 Dec 2026 · 21:00 IST',
    supply: 1200,
    basePriceAda: 32,
    maxResaleMarkupPercent: 15,
    royaltyPercent: 7.5,
    image: galleElectronicImg,
    tiers: [
      {
        id: 'GENERAL',
        label: 'Rampart Floor',
        priceAda: 32,
        discountNote: 'Standard CIP-68 Pass',
        requireMinAge18: false,
        requireStudent: false,
      },
      {
        id: 'VIP_18_PLUS',
        label: '18+ Bastion Terrace',
        priceAda: 60,
        discountNote: 'Midnight ZK Age Proof',
        requireMinAge18: true,
        requireStudent: false,
      },
      {
        id: 'STUDENT_ZK',
        label: 'University Student (-50%)',
        priceAda: 16,
        discountNote: 'ZK University Attestation',
        requireMinAge18: false,
        requireStudent: true,
      },
    ],
  },
];

export function isCardanoContractsConfigured(): boolean {
  return Boolean(
    NOCTIS_CONFIG.cardanoScriptAddress && NOCTIS_CONFIG.cardanoPolicyId
  );
}

export function isMidnightContractConfigured(): boolean {
  return Boolean(NOCTIS_CONFIG.midnightContractAddress);
}
