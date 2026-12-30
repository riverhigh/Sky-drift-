export type CommsContactId = 'blackjack' | 'safeos' | 'dispatch';

export interface CommsContact {
  id: CommsContactId;
  name: string;
  role: string;
  accent: string;
  tagline: string;
}

export interface CommsMessage {
  id: string;
  contactId: CommsContactId;
  sender: string;
  clock: string;
  text: string;
  read: boolean;
  bonusCr?: number;
  kind: 'brief' | 'update' | 'receipt' | 'alert';
}

export interface IncomingCallState {
  contactId: CommsContactId;
  name: string;
  role: string;
  reason: string;
  lines: string[];
  bonusHotCr: number;
  bonusCleanCr: number;
  ttl: number;
}

export interface ActiveCallState {
  contactId: CommsContactId;
  name: string;
  role: string;
  accent: string;
  lines: string[];
  lineIndex: number;
  lineTimer: number;
  bonusHotCr: number;
  bonusCleanCr: number;
  bonusClaimed: boolean;
  canRequestContract: boolean;
}

export interface CommsSaveData {
  messages: CommsMessage[];
  lastCalledAt: Partial<Record<CommsContactId, string>>;
}

export const COMMS_CONTACTS: CommsContact[] = [
  {
    id: 'blackjack',
    name: 'BLACKJACK',
    role: 'Underground Fixer',
    accent: '#fb7185',
    tagline: 'Contracts · HOT CR turn-ins',
  },
  {
    id: 'safeos',
    name: 'SAFE-01 OS',
    role: 'Penthouse Security',
    accent: '#38bdf8',
    tagline: 'Rig alerts · Pad status',
  },
  {
    id: 'dispatch',
    name: 'DISPATCH',
    role: 'City Transit & Alerts',
    accent: '#fbbf24',
    tagline: 'Aero-Taxi · Wanted advisories',
  },
];

export function getContactById(id: CommsContactId): CommsContact {
  return COMMS_CONTACTS.find((c) => c.id === id) ?? COMMS_CONTACTS[0];
}

export function createDefaultCommsSave(): CommsSaveData {
  return {
    messages: [
      {
        id: 'seed-bj-1',
        contactId: 'blackjack',
        sender: 'BLACKJACK',
        clock: '18:40',
        text: 'Channel encrypted. Pull Contraband, Car Boost, or Data Heist jobs from Missions. Call me when a job wraps for bonus HOT CR.',
        read: false,
        kind: 'brief',
      },
      {
        id: 'seed-os-1',
        contactId: 'safeos',
        sender: 'SAFE-01 OS',
        clock: '18:40',
        text: 'Both desk monitors online. Launder HOT CR through DISP-02 before hitting the fleet terminal.',
        read: true,
        kind: 'update',
      },
    ],
    lastCalledAt: {},
  };
}

export function normalizeCommsSave(raw: unknown): CommsSaveData {
  if (!raw || typeof raw !== 'object') return createDefaultCommsSave();
  const obj = raw as Partial<CommsSaveData>;
  const messages = Array.isArray(obj.messages)
    ? obj.messages
        .filter((m): m is CommsMessage => Boolean(m && typeof m.text === 'string' && typeof m.contactId === 'string'))
        .slice(0, 30)
    : createDefaultCommsSave().messages;
  return {
    messages: messages.length > 0 ? messages : createDefaultCommsSave().messages,
    lastCalledAt: obj.lastCalledAt && typeof obj.lastCalledAt === 'object' ? { ...obj.lastCalledAt } : {},
  };
}

export function countUnreadMessages(messages: CommsMessage[], contactId?: CommsContactId): number {
  let n = 0;
  for (const m of messages) {
    if (!m.read && (!contactId || m.contactId === contactId)) n++;
  }
  return n;
}

export function buildCallLinesForContact(
  contactId: CommsContactId,
  ctx: {
    hotCredits: number;
    heatLevel: number;
    safeHouseCompromised: boolean;
    missionActive: boolean;
    minedBalance: number;
  }
): { lines: string[]; canRequestContract: boolean } {
  if (contactId === 'blackjack') {
    const lines = [
      ctx.heatLevel > 0
        ? `Watch your six—scanners show Heat ${ctx.heatLevel}/5 on your tail.`
        : 'Clean air on my end. Nice flying out there, pilot.',
      ctx.hotCredits > 0
        ? `You're sitting on ${ctx.hotCredits.toLocaleString()} HOT CR. Wash it on DISP-02 before buying fleet gear.`
        : 'Ready for another underground run whenever you want to earn dirty.',
      'Want me to queue up your next contract on the nav?',
    ];
    return { lines, canRequestContract: !ctx.missionActive };
  }
  if (contactId === 'safeos') {
    return {
      lines: [
        ctx.safeHouseCompromised
          ? 'Warning: rooftop bay is COMPROMISED. Shake pursuers before docking.'
          : 'AEGIS SAFE-01 perimeter green. Elevator and pad standing by.',
        `Background rig holds ${Math.floor(ctx.minedBalance)} mined CR ready to claim.`,
      ],
      canRequestContract: false,
    };
  }
  return {
    lines: [
      'Skyline Dispatch online. Aero-Taxis drop passengers directly on foot.',
      ctx.heatLevel > 0
        ? `Active APB on your signature (Heat ${ctx.heatLevel}/5). Engage Stealth to cool down.`
        : 'All transit lanes clear. Check JET-RENT kiosks for quick hop-flights.',
    ],
    canRequestContract: false,
  };
}
