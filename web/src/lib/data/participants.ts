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
    color: "#0E3428",
  },
  {
    id: "gulfpearl",
    name: "Gulf Pearl Logistics",
    shortName: "Gulf Pearl",
    city: "Jebel Ali",
    sector: "Logistics",
    address: "0xA100000000000000000000000000000000000002",
    color: "#1A4A38",
  },
  {
    id: "meridian",
    name: "Meridian Imports",
    shortName: "Meridian",
    city: "Sharjah",
    sector: "Import / re-export",
    address: "0xA100000000000000000000000000000000000003",
    color: "#C9A227",
  },
  {
    id: "sahara",
    name: "Sahara Components",
    shortName: "Sahara",
    city: "Abu Dhabi",
    sector: "Industrial parts",
    address: "0xA100000000000000000000000000000000000004",
    color: "#8F6F12",
  },
  {
    id: "fresh",
    name: "Emirates Fresh Foods",
    shortName: "Fresh",
    city: "Dubai",
    sector: "Food distribution",
    address: "0xA100000000000000000000000000000000000005",
    color: "#245A45",
  },
  {
    id: "crescent",
    name: "Crescent Tech Supply",
    shortName: "Crescent",
    city: "Dubai Internet City",
    sector: "Technology",
    address: "0xA100000000000000000000000000000000000006",
    color: "#3A7A62",
  },
  {
    id: "oasis",
    name: "Oasis Pharma Dist",
    shortName: "Oasis",
    city: "Abu Dhabi",
    sector: "Healthcare",
    address: "0xA100000000000000000000000000000000000007",
    color: "#E0BC4A",
  },
  {
    id: "barracuda",
    name: "Barracuda Marine Parts",
    shortName: "Barracuda",
    city: "Ajman",
    sector: "Maritime",
    address: "0xA100000000000000000000000000000000000008",
    color: "#5C8A74",
  },
];

export const PARTICIPANT_BY_ID = Object.fromEntries(
  PARTICIPANTS.map((p) => [p.id, p]),
) as Record<string, Participant>;
