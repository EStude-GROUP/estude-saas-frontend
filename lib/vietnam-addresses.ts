import units from "@/lib/data/vietnam-addresses/units.json";
import { normalizeSearchKeyword } from "@/lib/search-keyword";

export const vietnamProvinces = units;

function provinceKey(name: string) {
  return normalizeSearchKeyword(name).replace(/^(tinh|thanh pho|tp\.?)[\s]+/, "");
}

// Match short imported names without guessing across old administrative boundaries.
export function findVietnamProvince(name: string) {
  const key = provinceKey(name);
  return key ? vietnamProvinces.find((province) => provinceKey(province.name) === key) : undefined;
}
