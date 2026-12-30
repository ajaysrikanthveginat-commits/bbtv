import {expect,test} from "@playwright/test";

test("study plan, invite, icons and watch setup",async({page,browser})=>{
  await page.goto("/");
  await page.locator("#space-name").fill("Alex");
  await page.locator("#space-title").fill("Study circle");
  await page.getByRole("button",{name:"Create room",exact:true}).click();
  await expect(page.locator(".whiteboard-hint svg")).toHaveCSS("width","22px");
  await expect(page.locator("[data-share]")).toHaveCSS("opacity","1");
  await expect(page.locator(".stage-heading h1")).toHaveCSS("font-family",/BBTV Display/);
  await page.getByLabel("Study goal").fill("Explain recursion");
  await page.getByText("Start session",{exact:true}).click();
  await expect(page.locator(".session-plan time")).toBeVisible();
  await page.getByLabel("Group explanation").fill("A base case stops each chain.");
  await page.getByRole("button",{name:"Save recap"}).click();
  await expect(page.locator(".session-plan")).toContainText("A base case");
  await page.getByRole("button",{name:"Invite",exact:true}).click();
  const url=await page.getByLabel("Room invite link").inputValue();
  await page.getByLabel("Close invite").click();
  const guest=await browser.newPage({viewport:page.viewportSize()});
  try{
    await guest.goto(url);
    await expect(guest.locator("#space-name")).toBeInViewport();
    await guest.locator("#space-name").fill("Mira");
    await guest.getByRole("button",{name:"Check camera & microphone"}).click();
    await guest.getByRole("button",{name:"Done",exact:true}).click();
    await guest.getByRole("button",{name:"Join room",exact:true}).click();
    await expect(guest.locator(".space-dock")).toBeVisible({timeout:20000});
    await expect(guest.locator(".session-plan")).toContainText("A base case");
    await expect(guest.locator(".moderation")).toHaveCount(0);
    await page.locator(".activity-picker select").selectOption("watch");
    await expect(page.locator(".awaiting-video")).toHaveCSS("aspect-ratio","auto");
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await guest.goto(new URL("/privacy.html",url).href);
    await expect(guest.locator("h1")).toHaveText("Privacy and sharing rules");
  }finally{await guest.close()}
});
