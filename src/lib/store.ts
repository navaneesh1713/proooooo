import { MatchCandidate, NotificationLog, ReportItem } from "./types";

interface StoreState {
  items: ReportItem[];
  matches: MatchCandidate[];
  notifications: NotificationLog[];
}

function createInitialState(): StoreState {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

  return {
    items: [
      {
        id: "lost-1",
        type: "lost",
        title: "Student ID Card (University Campus)",
        category: "ID Card",
        description:
          "Blue lanyard with my university student ID card. Has a small coffee stain on the back sleeve.",
        location: "Main Library, 2nd Floor Study Area",
        timestamp: hoursAgo(5),
        contactEmail: "aarav.sharma@university.edu",
        aiTags: ["student id", "blue lanyard", "library", "card"],
        status: "open",
        createdAt: hoursAgo(4.5),
      },
      {
        id: "lost-2",
        type: "lost",
        title: "Sony WH-1000XM4 Wireless Headphones",
        category: "Electronics",
        description:
          "Matte black over-ear noise cancelling headphones inside a dark grey zip case.",
        location: "Engineering Auditorium, Row C",
        timestamp: hoursAgo(8),
        contactEmail: "maya.patel@university.edu",
        aiTags: ["sony", "black", "headphones", "grey case", "auditorium"],
        status: "open",
        createdAt: hoursAgo(7.5),
      },
      {
        id: "lost-3",
        type: "lost",
        title: "Brown Leather Bifold Wallet",
        category: "Wallet",
        description:
          "Slim brown leather wallet containing metro card and a gym membership tag.",
        location: "Student Union Cafeteria",
        timestamp: hoursAgo(12),
        contactEmail: "liam.chen@university.edu",
        aiTags: ["brown leather", "wallet", "metro card", "cafeteria"],
        status: "open",
        createdAt: hoursAgo(11),
      },
      {
        id: "found-1",
        type: "found",
        title: "University ID on Blue Lanyard",
        category: "ID Card",
        description:
          "Found a student ID card attached to a navy/blue lanyard near the quiet study desks.",
        location: "Main Library 2nd Floor",
        timestamp: hoursAgo(4),
        contactEmail: "library.desk@university.edu",
        secretDetail: "Name on card is Aarav Sharma, ID ends in 4821",
        aiTags: ["id card", "blue lanyard", "library", "desk"],
        status: "open",
        createdAt: hoursAgo(3.8),
      },
      {
        id: "found-2",
        type: "found",
        title: "Black Over-Ear Headphones in Grey Case",
        category: "Electronics",
        description:
          "Picked up black Sony wireless headphones left under a seat after the tech talk.",
        location: "Engineering Hall Auditorium",
        timestamp: hoursAgo(7),
        contactEmail: "events.team@university.edu",
        secretDetail: "There is a small yellow smiley sticker inside the grey case",
        aiTags: ["black", "sony", "headphones", "grey case", "auditorium"],
        status: "open",
        createdAt: hoursAgo(6.5),
      },
      {
        id: "found-3",
        type: "found",
        title: "Hardcover Algorithms Textbook",
        category: "Book",
        description:
          "Introduction to Algorithms (CLRS) hardcover with sticky notes inside.",
        location: "Science Building Room 104",
        timestamp: hoursAgo(3),
        contactEmail: "security@university.edu",
        secretDetail: "Owner wrote 'Property of R. Verma' on page 3",
        aiTags: ["book", "algorithms", "hardcover", "sticky notes"],
        status: "open",
        createdAt: hoursAgo(2.5),
      },
    ],
    matches: [],
    notifications: [
      {
        id: "notif-1",
        recipientEmail: "system@lostfound.ai",
        subject: "Agentic System Ready",
        message:
          "6 active reports loaded (3 lost, 3 found). Run the AI Matching Agent to identify potential matches.",
        createdAt: hoursAgo(1),
      },
    ],
  };
}

const globalForStore = globalThis as unknown as {
  __lostFoundStore?: StoreState;
};

export function getStore(): StoreState {
  if (!globalForStore.__lostFoundStore) {
    globalForStore.__lostFoundStore = createInitialState();
  }
  return globalForStore.__lostFoundStore;
}

export function resetStore(): StoreState {
  globalForStore.__lostFoundStore = createInitialState();
  return globalForStore.__lostFoundStore;
}
