import test from "node:test";
import assert from "node:assert/strict";
import {avatarOutfits,defaultAvatar,validAvatar} from "../src/spaces/avatarProfile.ts";

test("avatar outfits extend existing profiles without invalidating older profiles",()=>{
  const {outfit,...legacy}=defaultAvatar;
  assert.equal(validAvatar(legacy),true);
  assert.equal(validAvatar(defaultAvatar),true);
  for (let i=0;i<avatarOutfits.length;i++) assert.equal(validAvatar({...legacy,outfit:i}),true);
  for (const bad of [-1,avatarOutfits.length,1.5,null,"1"]) assert.equal(validAvatar({...legacy,outfit:bad}),false);
  assert.equal(validAvatar({...legacy,extra:"unexpected"}),false);
  assert.equal(validAvatar([]),false);
});
