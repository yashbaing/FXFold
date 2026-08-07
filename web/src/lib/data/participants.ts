import type { Participant } from "@/lib/solver/types";

/** Eight UAE SME participants for the hackathon demo network. */
export const PARTICIPANTS: Participant[] = [
  {
    id: "alnoor",
    name: "Al Noor Trading",
    shortName: "Al Noor",
    city: "Dubai",
    sector: "General trade",
    address: "0xA100000000000000000000000000000000000001",
    color: "#2dd4bf",
  },
  {
    id: "gulfpearl",
    name: "Gulf Pearl Logistics",
    shortName: "Gulf Pearl",
    city: "Jebel Ali",
    sector: "Logistics",
    address: "0xA100000000000000000000000000000000000002",
    color: "#38bdf8",
  },
  {
    id: "meridian",
    name: "Meridian Imports",
    shortName: "Meridian",
    city: "Sharjah",
    sector: "Import / re-export",
    address: "0xA100000000000000000000000000000000000003",
    color: "#fbbf24",
  },
  {
    id: "sahara",
    name: "Sahara Components",
    shortName: "Sahara",
    city: "Abu Dhabi",
    sector: "Industrial parts",
    address: "0xA100000000000000000000000000000000000004",
    color: "#fb7185",
  },
  {
    id: "fresh",
    name: "Emirates Fresh Foods",
    shortName: "Fresh",
    city: "Dubai",
    sector: "Food distribution",
    address: "0xA100000000000000000000000000000000000005",
    color: "#a3e635",
  },
  {
    id: "crescent",
    name: "Crescent Tech Supply",
    shortName: "Crescent",
    city: "Dubai Internet City",
    sector: "Technology",
    address: "0xA100000000000000000000000000000000000006",
    color: "#c084fc",
  },
  {
    id: "oasis",
    name: "Oasis Pharma Dist",
    shortName: "Oasis",
    city: "Abu Dhabi",
    sector: "Healthcare",
    address: "0xA100000000000000000000000000000000000007",
    color: "#f472b6",
  },
  {
    id: "barracuda",
    name: "Barracuda Marine Parts",
    shortName: "Barracuda",
    city: "Ajman",
    sector: "Maritime",
    address: "0xA100000000000000000000000000000000000008",
    color: "#67e8f9",
  },
];

export const PARTICIPANT_BY_ID = Object.fromEntries(
  PARTICIPANTS.map((p) => [p.id, p]),
) as Record<string, Participant>;
