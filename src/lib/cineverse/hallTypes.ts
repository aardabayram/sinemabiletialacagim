import {normalizeText} from "./filters";

export const HALL_OPTIONS = [
  {value:"standard",label:"Standart"},
  {value:"imax",label:"IMAX"},
  {value:"4dx",label:"4DX"},
  {value:"screenx",label:"ScreenX"},
  {value:"premium",label:"Premium Cinema"},
  {value:"skybox",label:"Skybox / SKY"},
  {value:"goldclass",label:"Gold Class"},
  {value:"starium",label:"Starium"},
  {value:"d-box",label:"D-BOX"},
  {value:"other",label:"Diğer özel salonlar"},
] as const;
export type HallType = typeof HALL_OPTIONS[number]["value"];
const aliases: ReadonlyArray<[HallType,RegExp]> = [
  ["imax",/\bimax\b/],
  ["4dx",/\b4\s*dx\b/],
  ["screenx",/\bscreen\s*x\b/],
  ["premium",/\bpremium(?:\s+cinema)?\b/],
  ["skybox",/\bsky\s*box\b|\bsky\b/],
  ["goldclass",/\bgold\s*class\b/],
  ["starium",/\bstarium\b/],
  ["d-box",/\bd\s*box\b/],
];

export function hallTypes(tech?:string, formatLabel?:string): HallType[] {
  const raw = normalizeText(tech ?? "").replace(/[-_]+/g," ");
  const format = normalizeText(formatLabel ?? "").replace(/[-_]+/g," ");
  const found = aliases.filter(([,re])=>re.test(raw)||re.test(format)).map(([kind])=>kind);
  if (found.length) return found;
  // Do not promote a whole cinema's technology list to a session attribute.
  // A session without a special-hall marker is treated as standard.
  const generic = /^(?:standard|standart|normal|classic|klasik|2d|3d|digital|dijital|none|null|false|0|\s|[,;:/|\[\]"'])+$/;
  if (!raw || generic.test(raw)) return ["standard"];
  return ["other"];
}

export function matchesHall(tech:string|undefined, formatLabel:string|undefined, chosen:readonly HallType[]):boolean {
  return !chosen.length || hallTypes(tech,formatLabel).some(t=>chosen.includes(t));
}

export function hallLabels(tech?:string, formatLabel?:string):string[] {
  return hallTypes(tech,formatLabel).map(t=>t==="other" ? (tech?.trim() || "Diğer özel salon") : HALL_OPTIONS.find(o=>o.value===t)!.label);
}
