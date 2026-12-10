import { AgentMatch, BelongingRecord, PipelineEvent } from "./models";

export interface Repository {
  records: Map<string, BelongingRecord>;
  matches: Map<string, AgentMatch>;
  events: PipelineEvent[];
}

function seedRepository(): Repository {
  const now = Date.now();
  const ago = (hours: number) => new Date(now - hours * 3600_000).toISOString();

  const records = new Map<string, BelongingRecord>();
  const initial: BelongingRecord[] = [
    {
      id: "L-101",
      kind: "lost",
      name: "Apple AirPods Pro (2nd Gen)",
      category: "Electronics",
      details: "White charging case with a matte black silicone sleeve.",
      zone: "North Transit Concourse, Gate 4",
      occurredAt: ago(6),
      email: "rohan.k@example.com",
      keywords: ["apple", "airpods", "white", "black sleeve", "gate 4"],
      state: "active",
    },
    {
      id: "L-102",
      kind: "lost",
      name: "TechConf 2026 Speaker Badge",
      category: "ID / Badge",
      details: "Orange lanyard with laminated speaker pass.",
      zone: "Main Keynote Hall B",
      occurredAt: ago(3),
      email: "priya.nair@example.com",
      keywords: ["badge", "orange lanyard", "speaker", "hall b"],
      state: "active",
    },
    {
      id: "F-201",
      kind: "found",
      name: "AirPods Case in Black Silicone Cover",
      category: "Electronics",
      details: "Found white earbuds case inside a black protective cover near Gate 4 benches.",
      zone: "North Concourse Gate 4",
      occurredAt: ago(5),
      email: "lostdesk@transit.org",
      hiddenProof: "Engraved initials R.K. on the inside lid",
      keywords: ["airpods", "black cover", "white", "gate 4"],
      state: "active",
    },
    {
      id: "F-202",
      kind: "found",
      name: "Conference Pass on Orange Lanyard",
      category: "ID / Badge",
      details: "Picked up an orange-lanyard conference badge under seat 14.",
      zone: "Keynote Hall B",
      occurredAt: ago(2),
      email: "concierge@techconf.org",
      hiddenProof: "Badge belongs to Priya Nair",
      keywords: ["conference", "orange lanyard", "badge", "hall b"],
      state: "active",
    },
    {
      id: "F-203",
      kind: "found",
      name: "Silver Keychain with 3 Keys",
      category: "Keys / Access",
      details: "Set of 3 house/office keys with a small green carabiner.",
      zone: "West Cafeteria",
      occurredAt: ago(4),
      email: "security@transit.org",
      hiddenProof: "Green carabiner has 'MTB' stamped on it",
      keywords: ["keys", "silver", "green carabiner", "cafeteria"],
      state: "active",
    },
  ];

  for (const r of initial) {
    records.set(r.id, r);
  }

  return {
    records,
    matches: new Map(),
    events: [
      {
        id: "ev-init",
        stage: "INTAKE",
        text: "Repository initialized with 5 active records (2 lost, 3 found).",
        at: ago(1),
      },
    ],
  };
}

const g = globalThis as unknown as { __lfRepo?: Repository };

export function getRepo(): Repository {
  if (!g.__lfRepo) {
    g.__lfRepo = seedRepository();
  }
  return g.__lfRepo;
}

export function resetRepo(): Repository {
  g.__lfRepo = seedRepository();
  return g.__lfRepo;
}
