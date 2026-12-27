import type {AvatarProfile} from "./protocol";

export const avatarOutfits = [
  {name:"Forest",color:"#385b4d"}, {name:"Ocean",color:"#315f87"},
  {name:"Berry",color:"#9f506f"}, {name:"Sunset",color:"#c17940"},
  {name:"Slate",color:"#4d5065"}, {name:"Lavender",color:"#7763a6"},
] as const;
export const defaultAvatar: AvatarProfile = {skin:1,hair:0,background:0,glasses:false,expression:"smile",outfit:0};
const index = (n: unknown, length: number) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < length;
export function validAvatar(value: unknown): value is AvatarProfile {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const a = value as AvatarProfile;
  return Object.keys(a).every(key=>["skin","hair","background","glasses","expression","outfit"].includes(key)) &&
    index(a.skin,5) && index(a.hair,4) && index(a.background,5) &&
    (a.outfit === undefined || index(a.outfit,avatarOutfits.length)) &&
    typeof a.glasses === "boolean" && ["smile","laugh","wow","calm"].includes(a.expression);
}
