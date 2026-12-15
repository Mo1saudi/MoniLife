export type AdhanRights = "licensed" | "user-approved";

export type AdhanVariant = "full" | "short";

export type AdhanSoundEntry = {
  id: string;
  name: string;
  sizeBytes: number;
  shortSizeBytes: number;
  rights: AdhanRights;
  author: string;
  license: string;
  sourceUrl: string;
};
